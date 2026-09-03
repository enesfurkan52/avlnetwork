import "server-only";

export interface TransactionalMailTemplate {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function emailLayout({
  actionLabel,
  actionUrl,
  content,
  eyebrow,
  preheader,
  title,
}: {
  actionLabel?: string;
  actionUrl?: string;
  content: string;
  eyebrow: string;
  preheader: string;
  title: string;
}): string {
  const action =
    actionLabel && actionUrl
      ? `<tr><td style="padding:8px 40px 32px"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#66d9cf;color:#041018;font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(actionLabel)}</a></td></tr>`
      : "";

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#050b13;color:#edf4f8;font-family:Inter,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background:#050b13">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;border:1px solid #183044;border-radius:18px;background:#09131f;overflow:hidden">
<tr><td style="padding:30px 40px 18px;border-bottom:1px solid #183044"><div style="color:#66d9cf;font-size:12px;font-weight:700;letter-spacing:3px">AVIATION LOUNGE</div></td></tr>
<tr><td style="padding:34px 40px 10px;color:#7f9bad;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase">${escapeHtml(eyebrow)}</td></tr>
<tr><td style="padding:0 40px 18px"><h1 style="margin:0;color:#f3f7fa;font-size:30px;line-height:1.18;letter-spacing:-.6px">${escapeHtml(title)}</h1></td></tr>
<tr><td style="padding:0 40px 22px;color:#a9bac6;font-size:16px;line-height:1.7">${content}</td></tr>
${action}
<tr><td style="padding:24px 40px;border-top:1px solid #183044;color:#637b8d;font-size:12px;line-height:1.6">This is an automated security message from AVL Network. Never share your password or a security link.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function tokenLink(path: string, appUrl: string, token: string): string {
  const link = new URL(path, appUrl);
  link.hash = `token=${encodeURIComponent(token)}`;
  return link.toString();
}

export function verificationEmailTemplate(
  appUrl: string,
  token: string,
): TransactionalMailTemplate {
  const link = tokenLink("/verify-email", appUrl, token);
  return {
    subject: "Verify your AVL Network account",
    html: emailLayout({
      actionLabel: "Verify email address",
      actionUrl: link,
      content:
        '<p style="margin:0 0 14px">Your AVL Network pilot account is ready for verification.</p><p style="margin:0">Use the secure link below within 24 hours. The link can be used once.</p>',
      eyebrow: "Account verification",
      preheader:
        "Verify your email address to activate your AVL Network account.",
      title: "Confirm your place on the network.",
    }),
    text: `Verify your AVL Network account\n\nUse this single-use link within 24 hours:\n${link}\n\nIf you did not create this account, you can ignore this email.`,
  };
}

export function passwordResetEmailTemplate(
  appUrl: string,
  token: string,
): TransactionalMailTemplate {
  const link = tokenLink("/reset-password", appUrl, token);
  return {
    subject: "Reset your AVL Network password",
    html: emailLayout({
      actionLabel: "Reset password",
      actionUrl: link,
      content:
        '<p style="margin:0 0 14px">We received a request to reset the password for your AVL Network account.</p><p style="margin:0">Use the secure link below within one hour. If you did not request this, no action is required.</p>',
      eyebrow: "Account recovery",
      preheader:
        "Use a secure, single-use link to reset your AVL Network password.",
      title: "A secure route back to your account.",
    }),
    text: `Reset your AVL Network password\n\nUse this single-use link within one hour:\n${link}\n\nIf you did not request a password reset, you can ignore this email.`,
  };
}

export function pilotIdReminderEmailTemplate(
  appUrl: string,
  pilotId: string,
): TransactionalMailTemplate {
  const signInLink = new URL("/sign-in", appUrl).toString();
  const safePilotId = escapeHtml(pilotId);
  return {
    subject: "Your AVL Pilot ID",
    html: emailLayout({
      actionLabel: "Return to sign in",
      actionUrl: signInLink,
      content: `<p style="margin:0 0 16px">Your permanent AVL Pilot ID is:</p><div style="display:inline-block;padding:14px 18px;border:1px solid #285066;border-radius:10px;background:#07101a;color:#66d9cf;font-size:26px;font-weight:800;letter-spacing:3px">${safePilotId}</div><p style="margin:18px 0 0">Keep this ID available when signing in to AVLpilot. If you did not request this reminder, review your account password.</p>`,
      eyebrow: "Pilot identity reminder",
      preheader: "Your permanent AVL Pilot ID is inside.",
      title: "Your Pilot ID is ready.",
    }),
    text: `Your AVL Pilot ID\n\nYour permanent Pilot ID is ${pilotId}.\n\nSign in: ${signInLink}\n\nIf you did not request this reminder, review your account password.`,
  };
}
