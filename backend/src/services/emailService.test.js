const test = require("node:test");
const assert = require("node:assert/strict");
const { sendEmail, isEmailConfigured } = require("./emailService");

function withEnv(vars, fn) {
  const saved = {};
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key];
    if (vars[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = vars[key];
    }
  }
  const origFetch = global.fetch;

  return Promise.resolve()
    .then(fn)
    .finally(() => {
      global.fetch = origFetch;
      for (const key of Object.keys(vars)) {
        if (saved[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = saved[key];
        }
      }
    });
}

test("sendEmail returns mocked when no email credentials are configured", () =>
  withEnv(
    {
      SMTP_HOST: undefined,
      SMTP_USER: undefined,
      SMTP_PASS: undefined,
      SMTP_FROM: undefined,
      EMAIL_FROM: undefined,
      RESEND_API_KEY: undefined,
    },
    async () => {
      assert.equal(isEmailConfigured(), false);
      const res = await sendEmail({ to: "a@b.com", subject: "Hi", text: "Hello", html: "<p>Hello</p>" });
      assert.deepEqual(res, { sent: false, mocked: true });
    }
  ));

test("sendEmail automatically uses Resend HTTPS API when SMTP_HOST is smtp.resend.com", () =>
  withEnv(
    {
      SMTP_HOST: "smtp.resend.com",
      SMTP_PORT: "465",
      SMTP_SECURE: "true",
      SMTP_USER: "resend",
      SMTP_PASS: "re_test_key",
      SMTP_FROM: "onboarding@resend.dev",
      RESEND_API_KEY: undefined,
    },
    async () => {
      let captured;
      global.fetch = async (url, opts) => {
        captured = { url, opts, body: JSON.parse(opts.body) };
        return { ok: true, status: 200, json: async () => ({ id: "msg_123" }) };
      };

      assert.equal(isEmailConfigured(), true);
      const res = await sendEmail({
        to: "roommate@example.com",
        subject: "Reset",
        text: "Reset link",
        html: "<p>Reset link</p>",
      });

      assert.deepEqual(res, { sent: true, provider: "resend-api", id: "msg_123" });
      assert.equal(captured.url, "https://api.resend.com/emails");
      assert.equal(captured.opts.headers.Authorization, "Bearer re_test_key");
      assert.equal(captured.body.from, '"SplitMate" <onboarding@resend.dev>');
      assert.deepEqual(captured.body.to, ["roommate@example.com"]);
    }
  ));

test("sendEmail throws a descriptive error when Resend rejects the email", () =>
  withEnv(
    {
      RESEND_API_KEY: "re_test_key",
      SMTP_FROM: "onboarding@resend.dev",
      SMTP_HOST: undefined,
      SMTP_USER: undefined,
      SMTP_PASS: undefined,
    },
    async () => {
      global.fetch = async () => ({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        json: async () => ({
          name: "validation_error",
          message: "You can only send testing emails to your own email address.",
        }),
      });

      await assert.rejects(
        () =>
          sendEmail({
            to: "roommate@example.com",
            subject: "Reset",
            text: "Reset link",
            html: "<p>Reset link</p>",
          }),
        (err) => {
          assert.equal(err.status, 403);
          assert.match(err.message, /testing emails/);
          return true;
        }
      );
    }
  ));

test("sendEmail sends via Brevo HTTPS API when BREVO_API_KEY is configured", () =>
  withEnv(
    {
      BREVO_API_KEY: "xkeysib_test_key",
      EMAIL_FROM: "owner@gmail.com",
      RESEND_API_KEY: undefined,
      SMTP_HOST: undefined,
      SMTP_USER: undefined,
      SMTP_PASS: undefined,
    },
    async () => {
      let captured;
      global.fetch = async (url, opts) => {
        captured = { url, opts, body: JSON.parse(opts.body) };
        return { ok: true, status: 201, json: async () => ({ messageId: "<brevo-1>" }) };
      };

      assert.equal(isEmailConfigured(), true);
      const res = await sendEmail({
        to: "roommate@gmail.com",
        subject: "Reset",
        text: "Reset link",
        html: "<p>Reset link</p>",
      });

      assert.deepEqual(res, { sent: true, provider: "brevo-api", id: "<brevo-1>" });
      assert.equal(captured.url, "https://api.brevo.com/v3/smtp/email");
      assert.equal(captured.opts.headers["api-key"], "xkeysib_test_key");
      assert.deepEqual(captured.body.sender, { name: "SplitMate", email: "owner@gmail.com" });
      assert.deepEqual(captured.body.to, [{ email: "roommate@gmail.com" }]);
      assert.equal(captured.body.textContent, "Reset link");
      assert.equal(captured.body.htmlContent, "<p>Reset link</p>");
    }
  ));

test("sendEmail preserves already-formatted sender address", () =>
  withEnv(
    {
      RESEND_API_KEY: "re_test_key",
      SMTP_FROM: "SplitMate <noreply@example.com>",
    },
    async () => {
      let body;
      global.fetch = async (_url, opts) => {
        body = JSON.parse(opts.body);
        return { ok: true, status: 200, json: async () => ({ id: "msg_456" }) };
      };

      await sendEmail({ to: "r@example.com", subject: "Reset", text: "t", html: "<p>t</p>" });
      assert.equal(body.from, "SplitMate <noreply@example.com>");
    }
  ));
