// Terms & Conditions — 9278.io / Voice Agent Portal.
// Adapted from the Swadesh Mobile / SMSLocal terms (same legal operator),
// rewritten for voice-agent + virtual-number services instead of SMS/WhatsApp.
import { Link } from 'react-router-dom';
import Footer from '../components/Footer.jsx';
import Logo from '../components/Logo.jsx';

const LAST_UPDATED = '10 June 2026';

export default function Terms() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-white via-slate-50 to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-900">
      <header className="border-b border-slate-200 bg-white dark:bg-slate-900 dark:border-slate-800">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center justify-between">
          <Link to="/"><Logo size={40} showWordmark={false} /></Link>
          <Link to="/signin" className="text-sm font-medium text-sky-600 hover:underline">Sign in →</Link>
        </div>
      </header>

      <article className="mx-auto max-w-4xl px-6 py-12 prose prose-slate dark:prose-invert prose-headings:font-bold prose-h1:text-4xl prose-h2:text-2xl prose-h2:mt-10 prose-h3:text-lg prose-h3:mt-6 prose-p:leading-relaxed prose-li:my-1">
        <h1>Terms &amp; Conditions</h1>
        <p className="text-mute">Last updated: {LAST_UPDATED}</p>

        <p>
          These Terms &amp; Conditions (<strong>"Terms"</strong>) constitute a
          legally binding agreement between you (<strong>"Customer"</strong>,{' '}
          <strong>"you"</strong>, <strong>"your"</strong>) and{' '}
          <strong>Swadesh Mobile</strong>, the operator of <strong>9278.io</strong>{' '}
          and the Voice Agent Portal hosted at{' '}
          <a href="https://voice.9278.io">voice.9278.io</a>. By accessing our
          website, dashboard, APIs, or any related service (collectively, the{' '}
          <strong>"Services"</strong>), you confirm that you have read,
          understood, and agreed to these Terms together with our{' '}
          <Link to="/privacy">Privacy Policy</Link>.
        </p>

        <h2>1. Acceptance of Terms</h2>
        <p>
          By creating an account, integrating with our APIs, or otherwise using
          any feature of the Services, you accept these Terms. If you are
          entering into this agreement on behalf of a company or other legal
          entity, you represent that you have the authority to bind that entity.
        </p>

        <h2>2. Definitions</h2>
        <ul>
          <li><strong>Account</strong> — your registered account for accessing the Services.</li>
          <li><strong>AI Voice Agent</strong> — the automated conversational agent provisioned to answer or place calls on your virtual number.</li>
          <li><strong>Virtual Number / DID</strong> — the inbound telephone number assigned to your account through our upstream carrier partners.</li>
          <li><strong>Customer Data</strong> — information you upload or transmit through the Services, including knowledge base entries, prompts, greetings, recordings, transcripts and call metadata.</li>
          <li><strong>Wallet</strong> — your prepaid INR balance debited per minute of voice usage and per number rental cycle.</li>
          <li><strong>End-Recipient</strong> — the individual on the other end of a call placed or received through the Services.</li>
        </ul>

        <h2>3. Eligibility &amp; Account Registration</h2>
        <p>
          You must be 18+ and competent to contract under the Indian Contract
          Act, 1872. You must register a legitimate business entity (sole
          proprietorship, partnership, LLP, company, or registered trust /
          society). You agree to provide accurate KYC documents, including PAN,
          GST certificate (where applicable), and authorised signatory ID. You
          are responsible for keeping your credentials confidential. Submitting
          false information may result in suspension without refund.
        </p>

        <h2>4. Description of Services</h2>
        <p>The Services include, without limitation:</p>
        <ul>
          <li>AI voice agents using realtime large-language-model providers (e.g., Google Gemini, xAI Grok) for greeting, intent detection, and response generation.</li>
          <li>Inbound and outbound calling on Indian DIDs through TRAI-licensed carriers and Business Solution Providers.</li>
          <li>Multilingual text-to-speech and speech-to-text in English and major Indian languages (Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese).</li>
          <li>Call recording, real-time transcription, and AI-generated call summaries.</li>
          <li>Knowledge-base ingestion and per-number agent configuration.</li>
          <li>Wallet management, billing dashboards, and Razorpay-based recharge.</li>
        </ul>

        <h2>5. Subscription Plans, Wallet &amp; Pricing</h2>
        <p>
          We operate a two-part pricing model: (i) a recurring subscription plan
          (monthly or annual, e.g. Starter / Growth / Scale) covering included
          minutes and concurrent calls, and (ii) per-second voice charges
          debited from your prepaid Wallet for usage beyond included minutes.
          Pricing for additional DIDs, premium voice models, or realtime
          transcription is disclosed at the point of purchase.
        </p>
        <p>
          We reserve the right to revise subscription pricing, per-minute rates,
          and DID rental fees with <strong>15 days' prior notice</strong> by
          email or in-product banner. Upstream carrier or LLM-provider rate
          changes may take effect immediately and will be reflected in your
          next invoice or wallet debit.
        </p>

        <h2>6. Payment, Billing &amp; Wallet</h2>
        <p>
          Subscription fees are billed in advance; Wallet recharges are billed
          at the time of recharge. All amounts are exclusive of GST and other
          applicable taxes, which will be added at prevailing rates. Payments
          are processed through PCI-DSS-compliant gateways (currently Razorpay
          Software Pvt Ltd); full card numbers are not stored on our servers.
          Calls will not be placed and inbound minutes may be suspended if your
          Wallet balance is insufficient at the time the call is dispatched or
          answered.
        </p>

        <h2>7. Cancellation, Delivery &amp; Refund Policy</h2>

        <h3>7.1 Delivery of Services</h3>
        <p>
          The Services are <strong>digital</strong> in nature and have{' '}
          <strong>no physical shipment</strong>. Upon successful payment, your
          subscription plan and (where purchased) virtual numbers are
          provisioned automatically through our dashboard. Provisioning is
          typically completed within <strong>2–30 minutes</strong>, and in any
          event no later than <strong>24 hours</strong> after payment, subject
          to KYC verification and upstream carrier confirmation. You will
          receive a confirmation email and an in-portal notification once the
          plan is active and your AI voice agent is reachable on the assigned
          DID. The plan and any per-DID rental cycles are deemed{' '}
          <strong>"delivered"</strong> at the moment your agent becomes
          dial-able.
        </p>

        <h3>7.2 Cancellation by the Customer</h3>
        <p>
          You may cancel your subscription at any time by sending a written
          request to{' '}
          <a href="mailto:voice@9278.io">voice@9278.io</a> from the email
          address registered on your account. Cancellation is effective from
          the <strong>end of the then-current billing cycle</strong> (monthly
          or annual); we do not stop service mid-cycle once a plan has been
          activated. Per-DID rental cycles run independently of the main plan
          and are cancelled at the end of each DID's own 30-day cycle. No
          further auto-renewal will occur once cancellation is recorded.
        </p>

        <h3>7.3 Refund Window — Monthly Plans</h3>
        <p>
          You may request a full refund of the subscription fee for a{' '}
          <strong>monthly plan within seven (7) calendar days</strong> of the
          original purchase, provided that <strong>no minutes have been
          consumed</strong> on the plan and no DIDs assigned to the plan have
          been used to place or receive calls. Once even a single minute of
          conversation has been billed against the plan, the monthly
          subscription fee becomes non-refundable for that cycle. Wallet
          recharges follow the same principle (see §7.5 below).
        </p>

        <h3>7.4 Refund Window — Annual Plans</h3>
        <p>
          Annual / yearly plans are refundable within <strong>fourteen (14)
          calendar days</strong> of the original purchase on the same
          "no-minutes-consumed" basis as monthly plans. After the 14-day
          window, annual subscription fees are{' '}
          <strong>non-refundable</strong> for the remainder of the annual
          term, but you may continue to use the plan up to its scheduled
          expiry date and disable auto-renewal under §7.2.
        </p>

        <h3>7.5 Non-Refundable Items</h3>
        <p>
          The following amounts are <strong>non-refundable</strong> once
          incurred:
        </p>
        <ul>
          <li><strong>Consumed voice minutes</strong> — any minutes (or partial seconds, rounded per the per-second billing rate) used by your AI agent.</li>
          <li><strong>DID rental fees</strong> already deducted for a 30-day rental cycle that has begun, including pro-rated days.</li>
          <li><strong>Payment-gateway fees</strong> charged by Razorpay or the underlying card-network, which are deducted by the gateway and not retained by us.</li>
          <li><strong>Add-on packs</strong> (e.g. extra-minute top-ups, premium voice add-ons) once activated.</li>
          <li><strong>Service-suspension or termination</strong> resulting from your breach of these Terms, fraud, or violation of TRAI/DLT/DPDP requirements.</li>
        </ul>

        <h3>7.6 Refund Process and Timeline</h3>
        <p>
          Eligible refund requests must be sent to{' '}
          <a href="mailto:voice@9278.io">voice@9278.io</a> from the registered
          account email, stating the order ID, payment date, payment method,
          and reason for refund. We will acknowledge the request within{' '}
          <strong>two (2) business days</strong> and, if approved, process the
          refund to the original payment instrument within{' '}
          <strong>seven (7) to fourteen (14) business days</strong>. The
          actual credit may take an additional 2–5 business days to reflect
          on your statement, depending on your bank or card network. GST
          already remitted to the government on the original invoice may be
          adjusted via credit note in accordance with applicable tax rules.
        </p>

        <h3>7.7 Wallet Balances on Account Closure</h3>
        <p>
          Unused Wallet balance remaining at the time of account closure is{' '}
          <strong>not automatically refundable</strong>. At our sole
          discretion, the balance may either be (a) transferred to another
          active account that you operate, or (b) refunded after deducting
          gateway fees and any minimum-balance retention required to settle
          pending carrier invoices.
        </p>

        <h3>7.8 Chargebacks and Disputes</h3>
        <p>
          We strongly request that you contact us at{' '}
          <a href="mailto:voice@9278.io">voice@9278.io</a> before initiating a
          chargeback through your bank or card issuer. Unjustified chargebacks
          attract a processing fee of <strong>₹500 per dispute</strong> and
          may result in immediate suspension of the Services pending
          resolution.
        </p>

        <h2>8. User Responsibilities &amp; Acceptable Use</h2>
        <p>
          You are solely responsible for the content of calls placed or received
          through your AI voice agent and for any consents required. You must:
        </p>
        <ul>
          <li>Obtain valid, demonstrable opt-in consent from every End-Recipient before placing any outbound call through 9278.io.</li>
          <li>Honour opt-out (DND, "do not call") requests promptly — within 24 hours and in any event before the next contact attempt.</li>
          <li>Identify yourself or your business accurately at the start of every call; no impersonation.</li>
          <li>Configure your agent to disclose, where required by law, that the call is being recorded.</li>
        </ul>

        <h2>9. Prohibited Content and Activities</h2>
        <p>You must not use the Services to place or receive calls that are:</p>
        <ul>
          <li>Unlawful, fraudulent, deceptive, defamatory, obscene, or pornographic.</li>
          <li>In violation of the TRAI Telecom Commercial Communications Customer Preference Regulations, the Information Technology Act 2000, the Consumer Protection Act 2019, or the DPDP Act 2023.</li>
          <li>Promoting prohibited or restricted goods or services (illegal drugs, unregistered financial schemes, weapons, gambling where prohibited, and adult content) without the requisite licences.</li>
          <li>Designed to harass, threaten, or defraud the End-Recipient.</li>
        </ul>
        <p>
          We reserve the right to investigate suspected violations and to
          suspend or terminate accounts found in breach, without refund.
        </p>

        <h2>10. Telecom &amp; TRAI Compliance</h2>
        <p>
          All voice traffic dispatched through 9278.io is routed via
          TRAI-licensed access providers and carrier-grade SIP partners. You
          are responsible for any required Entity, Header, or Template
          registrations on the DLT framework (Jio, Airtel, Vi, BSNL) for
          outbound campaigns. Failure to comply with TRAI / DLT requirements
          may result in immediate suspension of the Services without refund.
        </p>

        <h2>11. Third-Party Platforms</h2>
        <p>
          Your use of the Services is also subject to the terms of the
          underlying providers we depend on, including but not limited to
          Razorpay (payments), Google (Gemini LLM and TTS), xAI Grok (call summaries and LLM fallback
          LLM and TTS), and our DID carrier partners. We pass
          through their decisions on rate limits, account suspensions, or
          policy violations and are not responsible for them.
        </p>

        <h2>12. Intellectual Property</h2>
        <p>
          All intellectual property rights in the 9278.io platform, including
          the website, logos, trademarks, software, source code, APIs,
          documentation, designs, and all derivative works, are owned by
          Swadesh Mobile or our licensors. We grant you a limited,
          non-exclusive, non-transferable, revocable licence to use the
          Services for your internal business purposes. You retain ownership
          of your Customer Data but grant us a worldwide licence to host,
          transmit, process, and back it up to provide the Services.
        </p>
        <p>
          You may not reverse engineer, decompile, resell, or sublicense any
          part of the Services without our prior written consent.
        </p>

        <h2>13. Confidentiality and Data Protection</h2>
        <p>
          Each party agrees to protect the confidential information of the
          other with the same degree of care it uses to protect its own,
          and in any event with no less than reasonable care. Processing of
          Personal Information is governed by our{' '}
          <Link to="/privacy">Privacy Policy</Link> and any executed Data
          Processing Addendum.
        </p>

        <h2>14. Service Availability</h2>
        <p>
          We will use commercially reasonable efforts to make the Services
          available 24×7, subject to scheduled maintenance, force majeure
          events, and outages or throttling imposed by upstream providers. We
          do not guarantee uninterrupted, error-free, or perfectly secure
          operation. SLA-backed uptime, where applicable, is documented in the
          relevant order form or addendum.
        </p>

        <h2>15. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted by law, in no event shall Swadesh
          Mobile, its directors, employees, affiliates, or licensors be liable
          for any indirect, incidental, special, consequential, exemplary, or
          punitive damages, including lost profits, lost revenue, or lost data.
          Our aggregate liability under or in connection with these Terms in
          any rolling 12-month period shall not exceed the total fees actually
          paid by you to 9278.io during that period.
        </p>

        <h2>16. Indemnification</h2>
        <p>
          You agree to indemnify, defend, and hold harmless Swadesh Mobile and
          its officers, directors, employees, affiliates, and licensors from
          any and all claims, damages, losses, or expenses (including
          reasonable legal fees) arising from your use of the Services,
          violation of these Terms, breach of third-party rights, the content
          of calls placed or received via your AI agent, or penalties levied
          by carriers, regulators, or LLM providers.
        </p>

        <h2>17. Term, Suspension and Termination</h2>
        <p>
          These Terms remain in effect for as long as you have an active
          account or use the Services. We may suspend or terminate without
          notice if you breach these Terms, fraud is detected, or payment is
          overdue. You may terminate your account at any time by sending a
          written request to{' '}
          <a href="mailto:voice@9278.io">voice@9278.io</a>. Termination
          does not entitle you to any refund of subscription fees, Wallet
          balance, or DID rental already paid.
        </p>

        <h2>18. Account Deletion</h2>
        <p>
          Once you have signed up, your account cannot be unilaterally
          self-deleted from the front-end interface for audit and compliance
          reasons. You may deactivate or submit a written deletion request to{' '}
          <a href="mailto:voice@9278.io">voice@9278.io</a>. Deletion is
          processed in accordance with our Privacy Policy, retaining records
          required by law (TRAI/DLT, GST, income tax).
        </p>

        <h2>19. Modifications to These Terms</h2>
        <p>
          We may amend these Terms from time to time. The updated version will
          be posted on this page with a revised "Last Updated" date. Material
          changes will be communicated by email or in-product notification at
          least 15 days before they take effect. Continued use after the
          effective date constitutes acceptance.
        </p>

        <h2>20. Force Majeure</h2>
        <p>
          Neither party shall be liable for any failure or delay in performance
          to the extent caused by an event beyond its reasonable control,
          including acts of God, war, terrorism, civil unrest, strikes,
          pandemics, government action, regulatory change, internet or telecom
          outages, or upstream-provider failures.
        </p>

        <h2>21. Governing Law and Jurisdiction</h2>
        <p>
          These Terms shall be governed by and construed in accordance with
          the laws of India, without regard to its conflict-of-laws principles.
          Courts at Swadesh Mobile's principal place of business shall have
          exclusive jurisdiction.
        </p>

        <h2>22. Dispute Resolution</h2>
        <p>
          The parties will attempt to resolve any dispute amicably within 30
          days of written notice. If the dispute is not resolved within that
          period, it shall be referred to and finally resolved by arbitration
          under the Arbitration and Conciliation Act, 1996, by a sole
          arbitrator mutually appointed by the parties. Arbitration shall be
          conducted in English at the seat designated by Swadesh Mobile.
        </p>

        <h2>23. Severability, Waiver and Entire Agreement</h2>
        <p>
          If any provision of these Terms is held invalid, the remaining
          provisions shall continue in full force. A waiver of any breach is
          not a waiver of any subsequent breach. These Terms, together with the{' '}
          <Link to="/privacy">Privacy Policy</Link> and any executed addenda,
          constitute the entire agreement between the parties on the subject
          matter and supersede all prior agreements.
        </p>

        <h2>24. Contact</h2>
        <p>
          <strong>Email:</strong> <a href="mailto:voice@9278.io">voice@9278.io</a><br />
          <strong>Website:</strong> <a href="https://voice.9278.io">voice.9278.io</a><br />
          <strong>Operator:</strong> Swadesh Mobile
        </p>
      </article>

      <Footer />
    </main>
  );
}
