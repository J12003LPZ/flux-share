import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
const virusTotalApiKey = process.env.VIRUS_TOTAL_KEY

const supabase = createClient(supabaseUrl, supabaseServiceKey)

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { fileId } = req.query

  if (!fileId) {
    return res.status(400).json({ error: 'fileId is required' })
  }

  try {
    // Get file from database
    const { data: file, error: fetchError } = await supabase
      .from('files')
      .select('*')
      .eq('id', fileId)
      .single()

    if (fetchError || !file) {
      return res.status(404).json({ error: 'File not found' })
    }

    // If already completed, return status
    if (['clean', 'infected', 'error'].includes(file.virus_scan_status)) {
      return res.status(200).json({
        status: file.virus_scan_status,
        file: file.virus_scan_status === 'clean' ? file : null,
        error: file.virus_scan_error,
      })
    }

    // If scanning and we have analysis ID, poll VirusTotal
    if (file.virus_scan_status === 'scanning' && file.virus_total_analysis_id && virusTotalApiKey) {
      try {
        const analysisResponse = await fetch(
          `https://www.virustotal.com/api/v3/analyses/${file.virus_total_analysis_id}`,
          {
            headers: {
              'x-apikey': virusTotalApiKey,
            },
          }
        )

        if (analysisResponse.ok) {
          const analysisData = await analysisResponse.json()
          const status = analysisData.data?.attributes?.status
          const stats = analysisData.data?.attributes?.stats

          if (status === 'completed') {
            const maliciousCount = stats?.malicious || 0
            const suspiciousCount = stats?.suspicious || 0

            let scanStatus = 'clean'
            let scanResult = null

            if (maliciousCount > 0 || suspiciousCount > 0) {
              scanStatus = 'infected'
              scanResult = {
                malicious: maliciousCount,
                suspicious: suspiciousCount,
                undetected: stats?.undetected || 0,
              }

              // If infected, remove the share slug to prevent sharing
              await supabase
                .from('files')
                .update({
                  virus_scan_status: scanStatus,
                  virus_scan_result: scanResult,
                  share_slug: null,
                })
                .eq('id', fileId)
            } else {
              scanResult = {
                malicious: 0,
                suspicious: 0,
                undetected: stats?.undetected || 0,
                harmless: stats?.harmless || 0,
              }

              await supabase
                .from('files')
                .update({
                  virus_scan_status: scanStatus,
                  virus_scan_result: scanResult,
                })
                .eq('id', fileId)
            }

            // Fetch updated file
            const { data: updatedFile } = await supabase
              .from('files')
              .select('*')
              .eq('id', fileId)
              .single()

            return res.status(200).json({
              status: scanStatus,
              file: scanStatus === 'clean' ? updatedFile : null,
              scanResult,
            })
          }
        }
      } catch (vtError) {
        console.error('VirusTotal poll error:', vtError)
      }
    }

    // Still scanning
    return res.status(200).json({
      status: file.virus_scan_status,
      file: null,
    })

  } catch (error) {
    console.error('Scan status error:', error)
    res.status(500).json({ error: error.message || 'Failed to check scan status' })
  }
}
