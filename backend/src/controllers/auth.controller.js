const bcrypt = require("bcrypt");
const crypto = require("crypto");
const prisma = require("../prismaClient");
const { signToken } = require("../utils/jwt");
const { sendEmail } = require("../services/emailService");

const SALT_ROUNDS = 10;

// POST /api/auth/signup
async function signup(req, res, next) {
  try {
    const { name, email, password, phoneNumber } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        phoneNumber: phoneNumber ? phoneNumber.trim() : null,
      },
    });

    const token = signToken({ sub: user.id, email: user.email });

    res.status(201).json({
      token,
      user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, upiId: user.upiId, phoneNumber: user.phoneNumber },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/login
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = signToken({ sub: user.id, email: user.email });

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, upiId: user.upiId, phoneNumber: user.phoneNumber },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/auth/me — used by the frontend to restore a session on refresh
async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, email: true, createdAt: true, avatarUrl: true, upiId: true, phoneNumber: true },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/forgot-password
async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      // Return success even if user not found to prevent email enumeration
      return res.json({ message: "If that email exists, a reset link has been sent." });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.user.update({
      where: { email },
      data: {
        resetToken: resetTokenHash,
        resetTokenExpiry,
      },
    });

    const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
    const resetLink = `${clientUrl}/reset-password/${resetToken}`;

    try {
      const result = await sendEmail({
        to: email,
        subject: "SplitMate — Password Reset Request",
        text: `You requested a password reset for your SplitMate account.\n\nClick the following link to reset your password (valid for 1 hour):\n${resetLink}\n\nIf you did not request this, please ignore this email.`,
        html: `<p>You requested a password reset for your SplitMate account.</p><p><a href="${resetLink}">Click here to reset your password</a></p><p>This link will expire in 1 hour.</p><p>If you did not request this, please ignore this email.</p>`,
      });

      if (result.sent) {
        console.log(`Password reset email sent to ${email} via ${result.provider}`);
      } else {
        // Fallback to console log for local development only
        console.log("\n===========================================");
        console.log("MOCK EMAIL SENT TO:", email);
        console.log("SUBJECT: Password Reset Request");
        console.log("LINK:", resetLink);
        console.log("===========================================\n");

        if (process.env.NODE_ENV === "production") {
          await prisma.user.update({
            where: { id: user.id },
            data: { resetToken: null, resetTokenExpiry: null },
          });
          return res.status(503).json({
            error: "Email service is not configured on the server. Please contact the admin.",
          });
        }
      }
    } catch (mailErr) {
      console.error("Failed to send password reset email:", {
        to: email,
        message: mailErr.message,
        code: mailErr.code,
        status: mailErr.status,
      });

      // Clean up the unsent token so stale tokens aren't left behind.
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: null, resetTokenExpiry: null },
      });

      return res.status(502).json({
        error: "Could not send password reset email right now. Please try again later or contact the admin.",
      });
    }

    res.json({ message: "If that email exists, a reset link has been sent." });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/reset-password
async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    const resetTokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const user = await prisma.user.findFirst({
      where: {
        resetToken: resetTokenHash,
        resetTokenExpiry: { gt: new Date() },
      },
    });

    if (!user) {
      return res.status(400).json({ error: "Invalid or expired reset token." });
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    res.json({ success: true, message: "Password reset successful." });
  } catch (err) {
    next(err);
  }
}

module.exports = { signup, login, me, forgotPassword, resetPassword };
