// Privacy Policy — 9278.io / Voice Agent Portal.
// Adapted from Swadesh Mobile / SMSLocal's policy (same legal operator),
// rewritten for voice-agent + virtual-number services.
import { Link } from 'react-router-dom';
import Footer from '../components/Footer.jsx';
import Logo from '../components/Logo.jsx';

const LAST_UPDATED = '10 June 2026';

export default function Privacy() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-white via-slate-50 to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-900">
      <header className="border-b border-slate-200 bg-white dark:bg-slate-900 dark:border-slate-800">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center justify-between">
          <Link to="/"><Logo size={40} showWordmark={false} /></Link>
          <Link to="/signin" className="text-sm font-medium text-sky-600 hover:underline">Sign in →</Link>
        </div>
      </header>

      <article className="mx-auto max-w-4xl px-6 py-12 prose prose-slate dark:prose-invert prose-headings:font-bold prose-h1:text-4xl prose-h2:text-2xl prose-h2:mt-10 prose-h3:text-lg prose-h3:mt-6 prose-p:leading-relaxed prose-li:my-1">
        <h1>Privacy Policy</h1>
        <p className="text-mute">Last updated: {LAST_UPDATED}</p>

        <h2>1. Introduction</h2>
        <p>
          Welcome to 9278.io (referred to as <strong>"9278.io"</strong>,{' '}
          <strong>"we"</strong>, <strong>"us"</strong>, or{' '}
          <strong>"our"</strong>). 9278.io is a brand owned and operated by{' '}
          <strong>Swadesh Mobile</strong>, providing AI voice receptionist
          services — including virtual phone number provisioning, realtime
          conversational voice agents, multilingual transcription, and call
          recording — to businesses across India and globally.
        </p>
        <p>
          This Privacy Policy explains how Swadesh Mobile collects, uses,
          stores, processes, discloses, and protects your information when you
          visit <a href="https://voice.9278.io">voice.9278.io</a>, register for
          an account, purchase or use any of our services, integrate with our
          APIs, or interact with our support team.
        </p>
        <p>
          By accessing our website or using any 9278.io service, you confirm
          that you have read, understood, and agreed to this Privacy Policy. If
          you do not agree, please discontinue use immediately.
        </p>
        <p>
          This Policy should be read together with our{' '}
          <Link to="/terms">Terms &amp; Conditions</Link> and any executed Data
          Processing Addendum.
        </p>

        <h2>2. Definitions</h2>
        <ul>
          <li><strong>"Personal Information"</strong> means any information that relates to an identified or identifiable natural person, as defined under the Digital Personal Data Protection Act, 2023 (DPDP Act) and the Information Technology Act, 2000.</li>
          <li><strong>"Customer Data"</strong> means information that you, the 9278.io customer, upload or transmit through our platform — including agent prompts, knowledge base entries, greetings, voice configurations, call recordings, and transcripts.</li>
          <li><strong>"End-Recipient"</strong> means the individual on the other end of a call placed or received via the 9278.io platform.</li>
          <li><strong>"Services"</strong> means all 9278.io products including DID provisioning, AI voice agents, realtime LLM-driven conversation, transcription, recording, analytics, and any future services.</li>
        </ul>

        <h2>3. Information We Collect</h2>

        <h3>3.1 Information You Provide to Us</h3>
        <ul>
          <li>Account registration data: name, business name, email address, mobile number, password, GSTIN, PAN, billing address, and authorised signatory details.</li>
          <li>KYC and onboarding documents required for DID acquisition and TRAI / DLT compliance.</li>
          <li>Payment information: card details, UPI ID, bank account details, and transaction records (processed through PCI-DSS-compliant payment gateways; we do not store full card numbers on our servers).</li>
          <li>Communications you send to our sales, support, billing, or grievance teams (including email, ticket, chat, and any recorded interactions).</li>
        </ul>

        <h3>3.2 Customer Data You Upload to Process</h3>
        <ul>
          <li>Voice agent configuration — greeting text, system prompts, persona definitions, and knowledge base entries.</li>
          <li>Per-call audio recordings, transcripts, and AI-generated summaries.</li>
          <li>End-recipient phone numbers and conversation metadata captured during inbound or outbound calls.</li>
        </ul>

        <h3>3.3 Information Collected Automatically</h3>
        <ul>
          <li>Device and connection data: IP address, browser type, device identifiers, operating system, time zone, and language settings.</li>
          <li>Usage data: pages visited, features used, API calls made, call statistics, and platform interactions.</li>
          <li>Call telemetry: duration, jitter, latency, end reason, and quality scores returned by our voice runtime and carrier partners.</li>
          <li>Cookies, web beacons, and similar tracking technologies — see Section 10 below.</li>
        </ul>

        <h3>3.4 Information from Third Parties</h3>
        <ul>
          <li>Identity verification, anti-fraud, and credit-risk information from authorised partners.</li>
          <li>Profile data from authentication providers if you sign in via Google, Microsoft, or similar.</li>
          <li>Information from Razorpay, telecom operators, LLM providers (Google, xAI Grok), and other integration partners.</li>
        </ul>

        <h2>4. How We Use Your Information</h2>
        <ul>
          <li>To create and manage your 9278.io account, verify your identity, and complete KYC / DLT onboarding.</li>
          <li>To deliver the Services — including provisioning DIDs, routing calls, generating AI responses, transcribing audio, and storing recordings.</li>
          <li>To process payments, issue invoices, calculate wallet balances, and manage subscriptions.</li>
          <li>To provide customer support, respond to grievances, and resolve technical issues.</li>
          <li>To improve, troubleshoot, and develop new features for our platform.</li>
          <li>To send service notifications, security alerts, billing reminders, and policy updates (transactional, cannot be opted out of while you remain a customer).</li>
          <li>To send promotional communications about our Services — you may opt out of marketing emails at any time.</li>
          <li>To detect, prevent, and investigate fraud, abuse, spam, security incidents, and violations of our Acceptable Use Policy.</li>
          <li>To comply with applicable laws, regulatory obligations, court orders, and lawful requests from government authorities in India and abroad.</li>
        </ul>

        <h2>5. AI Voice Agent &amp; Telecom Compliance</h2>
        <p>
          Our AI voice agents are powered by realtime large-language-model
          services (currently Google Gemini and xAI Grok). When a call is
          handled by your agent:
        </p>
        <ul>
          <li>The audio stream, transcription, and LLM responses are routed through Meta-hosted, Google-hosted, or xAI-hosted infrastructure, plus our own servers, in accordance with each provider's data-handling requirements.</li>
          <li>You confirm that you have obtained valid opt-in consent from every End-Recipient before placing any outbound call via 9278.io.</li>
          <li>We do not use End-Recipient voice data, transcripts, or summaries to train any model. They are processed solely to deliver the call, generate the summary, and provide analytics on your behalf.</li>
          <li>Voice and SIP traffic is delivered via TRAI-licensed access providers and Business Solution Providers. We retain consent records, scrubbing logs, and DLT identifiers for the period mandated by TRAI and the relevant operators.</li>
        </ul>

        <h2>6. Call Recording &amp; Transcription</h2>
        <p>
          Every inbound call answered by your AI agent is recorded by default
          and stored in encrypted object storage. You are responsible for
          configuring your agent to disclose the recording to the End-Recipient
          where required by law. Transcripts are generated using speech-to-text
          models from Google, xAI Grok, or equivalent providers. You may delete a
          recording or transcript through your dashboard at any time, subject
          to legally required retention.
        </p>

        <h2>7. Data Sharing and Disclosure</h2>
        <p>
          We do not sell, rent, or trade your Personal Information or Customer
          Data. We share information only as follows:
        </p>
        <ul>
          <li>With our LLM and voice-runtime providers (Google, xAI Grok) and dashboard partners (dashboard.9278.io) strictly to deliver the Services.</li>
          <li>With Indian telecom operators, carrier-grade SIP partners, and DLT registrars to provision DIDs and route calls.</li>
          <li>With payment processors (Razorpay), banks, and tax authorities to process payments and issue invoices.</li>
          <li>With authorised sub-processors and infrastructure providers (cloud hosting, email delivery, analytics, KYC) under written confidentiality and data protection obligations.</li>
          <li>With our channel partners, resellers, or affiliates only to the extent required to provision your account and provide support.</li>
          <li>With professional advisors (auditors, lawyers, insurers) under confidentiality.</li>
          <li>With law enforcement, regulators, or other government authorities when we are legally compelled to do so, or when disclosure is necessary to protect our rights, property, or the safety of users and the public.</li>
          <li>With a successor entity in the event of a merger, acquisition, restructuring, or sale of assets, with notice to affected users.</li>
        </ul>

        <h2>8. Data Retention</h2>
        <p>
          We retain Personal Information and Customer Data only for as long as
          necessary to fulfil the purposes for which it was collected, to
          provide the Services, to comply with our legal and regulatory
          obligations, to resolve disputes, and to enforce our agreements.
        </p>
        <ul>
          <li>Account and KYC records: retained for the life of the account plus the periods required by Indian law (typically 5–8 years after account closure).</li>
          <li>Call recordings and transcripts: retained for up to 180 days in active storage and longer in archival storage where required by regulators or by your subscription.</li>
          <li>Billing, invoicing, and tax records: retained for at least 8 years.</li>
          <li>Customer-uploaded knowledge base entries and agent configuration: retained while your account is active and deleted within 90 days of account closure, unless a longer period is required by law or by you.</li>
        </ul>

        <h2>9. Your Rights</h2>
        <p>
          Subject to applicable law, you have the following rights in respect
          of your Personal Information:
        </p>
        <ul>
          <li><strong>Right to access</strong> — obtain a summary of the Personal Information we hold about you.</li>
          <li><strong>Right to correction</strong> — request correction of inaccurate or incomplete information.</li>
          <li><strong>Right to erasure</strong> — request deletion of Personal Information no longer necessary, subject to legal retention requirements.</li>
          <li><strong>Right to grievance redressal</strong> — escalate complaints to our Grievance Officer (see Section 16).</li>
          <li><strong>Right to nominate</strong> — appoint another person to exercise your rights in the event of death or incapacity.</li>
        </ul>

        <h3>9.1 Additional Rights for EU/EEA Users (GDPR)</h3>
        <p>
          If you are located in the European Union or European Economic Area,
          the GDPR grants you additional rights including objection,
          restriction, portability, and the right to lodge a complaint with
          your local Supervisory Authority. Where we process your data as a
          processor on behalf of one of our customers, please direct your
          request to that customer (the controller). Where we process your
          data as a controller (e.g., your account information), you may
          contact us directly using the details in Section 18.
        </p>

        <h2>10. Cookies and Tracking Technologies</h2>
        <p>
          We use cookies and similar technologies (pixels, local storage,
          SDKs) to operate the website, remember your preferences, secure your
          account, measure usage, and improve the Services. You can control
          cookies through your browser settings; disabling certain cookies may
          limit features such as auto-login and analytics personalisation.
        </p>

        <h2>11. International Data Transfers</h2>
        <p>
          Your information may be processed and stored in India and in other
          countries where our service providers (including Google, xAI Grok, and
          our cloud-hosting partners) operate. Where data is transferred
          outside your country of residence, we rely on Standard Contractual
          Clauses, intra-group transfer agreements, and provider certifications
          to protect your information.
        </p>

        <h2>12. Children's Privacy</h2>
        <p>
          9278.io is intended exclusively for businesses and individuals over
          the age of 18 years. We do not knowingly collect Personal Information
          from children. If you believe a child has provided Personal
          Information to us, please contact us and we will take prompt steps
          to delete such information.
        </p>

        <h2>13. Third-Party Websites and Integrations</h2>
        <p>
          Our website and platform may contain links to or integrations with
          third-party services (including Razorpay, Google, xAI Grok,
          ). We are not responsible for the privacy practices of
          those third parties. We encourage you to review their privacy
          policies before sharing any information.
        </p>

        <h2>14. Data Security</h2>
        <p>
          We implement and maintain reasonable technical, administrative, and
          physical security measures designed to protect Personal Information
          from unauthorised access, alteration, disclosure, or destruction.
          These measures include TLS / SSL encryption in transit, encryption
          at rest for sensitive fields, role-based access controls,
          multi-factor authentication for administrative access, secure cloud
          hosting, periodic vulnerability assessments, and employee
          confidentiality obligations.
        </p>
        <p>
          Despite these measures, no method of transmission over the internet
          or electronic storage is 100% secure. You are responsible for
          keeping your account credentials confidential and notifying us
          immediately at <a href="mailto:voice@9278.io">voice@9278.io</a>{' '}
          if you suspect any unauthorised access.
        </p>

        <h2>15. Government and Law Enforcement Requests</h2>
        <p>
          Swadesh Mobile cooperates with valid requests from Indian and
          foreign government, security, defence, revenue, regulatory, and law
          enforcement authorities. We may disclose Personal Information and
          Customer Data when we are legally compelled to do so, when we
          believe in good faith that disclosure is necessary to comply with
          the law, to enforce our Terms, to protect our users, or to
          investigate fraud or threats to public safety.
        </p>

        <h2>16. Grievance Officer</h2>
        <p>
          In accordance with the Information Technology Act, 2000, the IT
          Rules 2011, and the Digital Personal Data Protection Act, 2023, the
          contact details of our Grievance Officer are set out below.
          Complaints will be acknowledged within 48 hours and resolved within
          the timelines prescribed by law.
        </p>
        <ul>
          <li><strong>Grievance Officer:</strong> MOHMADHUZEFA USMANBHAI KATHAWALA</li>
          <li><strong>Entity:</strong> Swadesh Mobile (operator of 9278.io)</li>
          <li><strong>Email:</strong> <a href="mailto:voice@9278.io">voice@9278.io</a></li>
        </ul>

        <h2>17. Cancellation, Delivery &amp; Refund Policy</h2>
        <p>
          This section summarises our cancellation, delivery, and refund
          practices as they affect the personal and account data you
          provide. The full policy is set out in our{' '}
          <Link to="/terms">Terms &amp; Conditions, §7</Link>.
        </p>

        <h3>17.1 Delivery of Services</h3>
        <p>
          The Services are <strong>fully digital</strong> — no physical
          goods are shipped. Upon successful payment, your plan and any
          purchased virtual numbers are provisioned through the dashboard
          typically within <strong>2–30 minutes</strong> and in any event no
          later than <strong>24 hours</strong>, subject to KYC and upstream
          carrier confirmation. A confirmation is sent to your registered
          email and shown in the portal once the AI voice agent is reachable
          on the assigned DID. From that moment, the plan and per-DID
          rental cycles are deemed delivered.
        </p>

        <h3>17.2 Cancellation</h3>
        <p>
          You can cancel auto-renewal at any time by writing to{' '}
          <a href="mailto:voice@9278.io">voice@9278.io</a> from the email
          address registered on your account. Cancellation takes effect at
          the end of the current monthly or annual billing cycle; per-DID
          rentals are cancelled at the end of each DID's own 30-day cycle.
          We do not interrupt service mid-cycle once a plan has been
          activated.
        </p>

        <h3>17.3 Refund Window</h3>
        <p>
          A full refund of the subscription fee is available within{' '}
          <strong>seven (7) calendar days</strong> for monthly plans and{' '}
          <strong>fourteen (14) calendar days</strong> for annual plans,
          provided that <strong>no minutes have been consumed</strong> on
          the plan and no DID assigned to the plan has been used. Once a
          single minute has been billed, the subscription fee for that
          cycle becomes non-refundable.
        </p>

        <h3>17.4 Non-Refundable Items</h3>
        <p>
          Consumed voice minutes, DID-rental fees for cycles already in
          progress, payment-gateway charges, activated add-on packs, and
          any fees attributable to service suspension or termination
          arising from your breach of these Terms are{' '}
          <strong>non-refundable</strong>.
        </p>

        <h3>17.5 Refund Processing</h3>
        <p>
          Eligible refunds are acknowledged within two (2) business days
          and credited to the original payment instrument within{' '}
          <strong>seven (7) to fourteen (14) business days</strong> after
          approval. Bank-side settlement may take an additional 2–5
          business days to reflect on your statement. GST already remitted
          may be adjusted through a credit note in accordance with
          applicable tax rules.
        </p>

        <h3>17.6 Personal Data on Cancellation</h3>
        <p>
          On cancellation or account closure, the personal and Customer
          Data we hold continues to be retained or deleted as described in{' '}
          <Link to="/privacy">§8 (Data Retention)</Link> of this Policy.
          Cancellation does not, by itself, trigger immediate deletion of
          records we are legally required to keep (TRAI/DLT, GST, income
          tax, anti-fraud).
        </p>

        <h2>18. Changes to This Privacy Policy</h2>
        <p>
          We may update this Privacy Policy from time to time to reflect
          changes in our practices, technology, legal requirements, or
          business operations. The updated version will be posted on this
          page with a revised "Last Updated" date. Where the changes are
          material, we will provide additional notice (such as via email or
          in-product notification). Your continued use of the Services after
          the effective date of the updated Policy constitutes your
          acceptance of the changes.
        </p>

        <h2>19. Contact Us</h2>
        <p>
          If you have any questions, requests, or concerns regarding this
          Privacy Policy or our data practices, please contact us at:
        </p>
        <ul>
          <li><strong>Email:</strong> <a href="mailto:voice@9278.io">voice@9278.io</a></li>
          <li><strong>Website:</strong> <a href="https://voice.9278.io">voice.9278.io</a></li>
          <li><strong>Operator:</strong> Swadesh Mobile</li>
        </ul>
      </article>

      <Footer />
    </main>
  );
}
