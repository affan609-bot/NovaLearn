import nodemailer from "nodemailer";

/**
 * SMTP configured? (Gmail App Password)
 * SMTP_USER / SMTP_PASS .env me hone chahiye.
 */
export const isEmailConfigured = () =>
  Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

/**
 * Sends an email. In dev mode (no SMTP creds) it prints to the server
 * console instead so the flow still works.
 * @returns {{delivered:boolean, dev:boolean}}
 */
const sendMail = async ({ to, subject, html, text }) => {
  if (!isEmailConfigured()) {
    console.log("\n────────── [DEV MODE • OTP EMAIL] ──────────");
    console.log(`To      : ${to}`);
    console.log(`Subject : ${subject}`);
    console.log(`Body    : ${text}`);
    console.log("────────────────────────────────────────────\n");
    return { delivered: false, dev: true };
  }

  const port = Number(process.env.SMTP_PORT || 587);

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS, // Gmail → App Password (16 chars)
    },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || `"NovaLearn" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
    text,
  });

  return { delivered: true, dev: false };
};

export default sendMail;
