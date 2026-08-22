import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/refund')({
  component: RefundPolicy,
});

function RefundPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-6">Refund & Cancellation Policy</h1>
      <p className="text-sm text-gray-500 mb-8">Last updated: August 2026</p>

      <div className="space-y-6 text-gray-700 leading-relaxed">
        <section>
          <h2 className="text-xl font-semibold mb-2">1. Subscription Cancellations</h2>
          <p>
            You can cancel your AliClean subscription at any time from your account or billing management page. Once canceled, you will retain access to your plan's features until the end of your current billing cycle.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">2. Refund Eligibility</h2>
          <p>
            We want you to be satisfied with AliClean. If you experience technical issues that prevent you from using the service, you may request a refund within 14 days of your initial purchase or subscription renewal.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">3. How to Request a Refund</h2>
          <p>
            To request a refund, please contact our support team with your account email and transaction receipt details provided by Paddle. Refund requests are reviewed on a case-by-case basis.
          </p>
        </section>
      </div>
    </div>
  );
}