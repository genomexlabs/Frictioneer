import React from 'react'
import { ArrowLeft } from 'lucide-react'

export const PrivacyPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#E6E6EA] antialiased selection:bg-[#2B948B]/40">
      <header className="border-b border-white/[0.08]">
        <div className="max-w-[780px] mx-auto px-6 h-[64px] flex items-center justify-between">
          <a
            href="/"
            className="inline-flex items-center gap-2.5 font-cond font-black italic text-[22px] tracking-[-0.02em] text-white"
          >
            <img src="/logo.png" alt="Frictioneer" className="w-7 h-7 rounded-[6px] object-cover" />
            <span>FRICTIONEER</span>
          </a>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] text-[#9A9AA8] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </a>
        </div>
      </header>

      <main className="max-w-[780px] mx-auto px-6 py-14 sm:py-18 space-y-10">
        <div className="space-y-2 border-b border-white/[0.08] pb-8">
          <div className="text-[11.5px] font-mono uppercase tracking-[0.12em] text-[#5EEAD4]">
            Legal · Privacy Policy
          </div>
          <h1 className="text-[32px] sm:text-[38px] font-semibold tracking-[-0.025em] text-white leading-tight">
            Privacy Policy
          </h1>
          <p className="text-[13.5px] text-[#7E7E8A] font-mono">
            Last updated: December 15, 2026
          </p>
        </div>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4]">
          <h2 className="text-[17px] font-semibold text-white">1. Overview</h2>
          <p>
            Frictioneer (&quot;we&quot;, &quot;our&quot;, or &quot;the application&quot;) is a desktop 3D
            game development IDE and waitlist service. This Privacy Policy explains what information
            we collect, how we use it, and how you can request deletion of your data.
          </p>
        </section>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4]">
          <h2 className="text-[17px] font-semibold text-white">2. Information We Collect</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="text-white font-medium">Account information:</strong> When you sign
              in using Google, GitHub, or Email via Firebase Authentication, we receive your unique
              account ID, email address, display name, and profile photo URL.
            </li>
            <li>
              <strong className="text-white font-medium">Onboarding preferences:</strong> Optional
              profile fields you provide during first-time setup (such as your name, role, studio or
              college name, primary game engine, and optional phone number).
            </li>
            <li>
              <strong className="text-white font-medium">Workspace &amp; chat history:</strong>{' '}
              Prompts and AI conversation threads you create inside Frictioneer are synced to your
              private Cloud Firestore account so you can access them across sessions.
            </li>
            <li>
              <strong className="text-white font-medium">Waitlist submissions:</strong> If you join
              the waitlist on our website, we collect your email address to reserve your access pass
              and send confirmation updates.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4]">
          <h2 className="text-[17px] font-semibold text-white">3. Local Files &amp; Project Security</h2>
          <p>
            Your Unity 6 project files, scripts, and 3D assets stay on your local computer inside
            your chosen workspace folder (defaulting to an isolated{' '}
            <code className="text-[#E6E6EA] bg-white/[0.06] px-1.5 py-0.5 rounded text-[13px]">
              FrictioneerWorkspace
            </code>{' '}
            directory). Only the specific prompt context and code snippets needed to answer your
            active request are transmitted securely over HTTPS to our AI backend.
          </p>
        </section>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4]">
          <h2 className="text-[17px] font-semibold text-white">4. How We Use Your Data</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>Authenticate your desktop session and sync your chat threads privately.</li>
            <li>Process AI code generation, physics setup, and tool requests through our backend.</li>
            <li>Monitor abuse, enforce rate limits, and deliver app updates.</li>
            <li>Send transactional waitlist confirmation and release invite emails.</li>
          </ul>
          <p>We never sell your personal data or source code to third parties.</p>
        </section>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4]">
          <h2 className="text-[17px] font-semibold text-white">5. Third-Party Services</h2>
          <p>Frictioneer relies on the following infrastructure providers to operate:</p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="text-white font-medium">Google Firebase (Auth &amp; Firestore):</strong>{' '}
              User authentication and private per-user cloud storage.
            </li>
            <li>
              <strong className="text-white font-medium">AI Model Providers:</strong> Requests are
              routed through our authenticated Render backend to configured LLM providers (such as
              OpenRouter and Thinking Machines Lab) strictly to generate responses.
            </li>
            <li>
              <strong className="text-white font-medium">Resend &amp; Formspark:</strong>{' '}
              Transactional waitlist confirmation emails.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4]">
          <h2 className="text-[17px] font-semibold text-white">6. Data Retention &amp; Deletion</h2>
          <p>
            You can delete individual chat threads directly inside Frictioneer at any time. To
            request complete deletion of your account, onboarding profile, and stored data, email us
            at{' '}
            <a
              href="mailto:admin@houdry.live"
              className="text-[#5EEAD4] hover:underline"
            >
              admin@houdry.live
            </a>{' '}
            from your registered email address and we will process your request promptly.
          </p>
        </section>

        <section className="space-y-3 text-[14.5px] leading-[1.7] text-[#B8B8C4] border-t border-white/[0.08] pt-8">
          <h2 className="text-[17px] font-semibold text-white">7. Contact</h2>
          <p>
            Questions about this Privacy Policy? Reach us at{' '}
            <a
              href="mailto:admin@houdry.live"
              className="text-[#5EEAD4] hover:underline"
            >
              admin@houdry.live
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  )
}
