import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/terms')({
  component: TermsOfService,
});

function TermsOfService() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-6">Terms of Service</h1>
      <p className="text-sm text-gray-500 mb-8">Last updated: August 2026</p>

      <div className="space-y-6 text-gray-700 leading-relaxed">
        <section>
          <h2 className="text-xl font-semibold mb-2">1. Acceptance of Terms</h2>
          <p>
            By accessing or using AliClean, you agree to be bound by these Terms of Service. If you do not agree to all of these terms, do not use our application.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">2. Description of Service</h2>
          <p>
            AliClean provides cloud-based data cleaning, file processing, and management utilities. We reserve the right to modify, suspend, or discontinue the service at any time with or without notice.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">3. Subscriptions and Payments</h2>
          <p>
            Paid plans are billed on a subscription basis via our Merchant of Record, Paddle. You agree to provide accurate billing information and authorize Paddle to charge your chosen payment method for recurring fees.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">4. User Content & Data</h2>
          <p>
            You retain full ownership of any data or files you upload to AliClean. We process your data solely to provide the cleaning and formatting features requested by you.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">5. Limitation of Liability</h2>
          <p>
            AliClean is provided on an "as is" and "as available" basis without warranties of any kind. We shall not be liable for any indirect, incidental, or consequential damages arising from your use of the service.
          </p>
        </section>
      </div>
    </div>
  );
}