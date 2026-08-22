import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/privacy')({
  component: PrivacyPolicy,
});

function PrivacyPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-6">Privacy Policy</h1>
      <p className="text-sm text-gray-500 mb-8">Last updated: August 2026</p>

      <div className="space-y-6 text-gray-700 leading-relaxed">
        <section>
          <h2 className="text-xl font-semibold mb-2">1. Information We Collect</h2>
          <p>
            We collect personal information that you provide to us directly, such as your name, email address, and account credentials when you register. Payment details are securely collected and processed entirely by our payment partner, Paddle.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">2. How We Use Your Information</h2>
          <p>
            We use the information we collect to operate, maintain, and provide you with the features of AliClean, communicate about updates or support, and manage your subscription.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">3. Data Security</h2>
          <p>
            We implement industry-standard security measures to protect your personal information and uploaded files. However, no method of transmission over the internet is 100% secure.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">4. Third-Party Services</h2>
          <p>
            We use trusted third-party services like Supabase for backend infrastructure and Paddle for billing. These services adhere to strict data protection standards.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-2">5. Contact Us</h2>
          <p>
            If you have any questions about this Privacy Policy, please reach out to us via our support contact channel.
          </p>
        </section>
      </div>
    </div>
  );
}