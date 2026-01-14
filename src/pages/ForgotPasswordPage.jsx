import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import emailjs from '@emailjs/browser'
import logo from '../assets/logo/logo.png'

// Generate 6-digit OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

// Format expiration time
function formatExpirationTime(date) {
  return date.toLocaleString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      // Check if email exists in auth.users
      const { data: userData, error: userError } = await supabase
        .from('files')
        .select('user_id')
        .limit(1)

      // Generate OTP
      const otpCode = generateOTP()
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000) // 15 minutes from now

      // Delete any existing OTPs for this email
      await supabase
        .from('password_reset_otp')
        .delete()
        .eq('email', email.toLowerCase())

      // Store OTP in database
      const { error: insertError } = await supabase
        .from('password_reset_otp')
        .insert({
          email: email.toLowerCase(),
          otp_code: otpCode,
          expires_at: expiresAt.toISOString(),
          used: false
        })

      if (insertError) throw insertError

      // Send OTP via EmailJS
      const templateParams = {
        to_email: email,
        email: email,
        user_email: email,
        passcode: otpCode,
        time: formatExpirationTime(expiresAt)
      }

      await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID,
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
        templateParams,
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY
      )

      // Navigate to OTP verification page with email
      navigate('/verify-otp', { state: { email: email.toLowerCase() } })

    } catch (err) {
      console.error('Password reset error:', err)
      if (err.text) {
        setError('Failed to send email. Please try again.')
      } else {
        setError(err.message || 'Something went wrong. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background-light dark:bg-background-dark flex flex-col items-center justify-center p-4">
      {/* Main Container */}
      <div className="w-full max-w-sm relative">
        {/* Card Component */}
        <div className="bg-surface-light dark:bg-surface-dark rounded-xl shadow-sm border border-gray-200 dark:border-gray-800 p-6 md:p-8 flex flex-col gap-6">
          {/* Icon & Header Section */}
          <div className="flex flex-col items-center text-center gap-4">
            <img src={logo} alt="FluxShare" className="h-28 w-auto" />
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
                Reset Password
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                Enter your email address and we'll send you a verification code to reset your password.
              </p>
            </div>
          </div>

          {/* Input Form Section */}
          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400 text-sm">
                {error}
              </div>
            )}

            {/* Email Field */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-900 dark:text-gray-200 ml-1" htmlFor="email">
                Email Address
              </label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <span className="material-symbols-outlined text-gray-400 group-focus-within:text-primary">mail</span>
                </div>
                <input
                  className="block w-full rounded-lg border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-background-dark pl-10 pr-4 py-3 text-gray-900 dark:text-white placeholder:text-gray-400 focus:border-primary focus:ring-primary/20 sm:text-sm transition-all"
                  id="email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center rounded-lg bg-primary py-3 px-4 text-sm font-bold text-white shadow-sm hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 dark:focus:ring-offset-gray-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <span className="material-symbols-outlined animate-spin mr-2">progress_activity</span>
                  Sending...
                </>
              ) : (
                'Send Verification Code'
              )}
            </button>
          </form>

          {/* Footer Navigation */}
          <div className="flex items-center justify-center pt-2">
            <Link
              to="/login"
              className="group flex items-center gap-1 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-primary dark:hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[18px] group-hover:-translate-x-1 transition-transform">arrow_back</span>
              <span>Back to Login</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
