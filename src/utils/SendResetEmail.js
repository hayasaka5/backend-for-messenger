// utils/sendResetEmail.js
import { Resend } from 'resend';

const resend = new Resend("re_Has67WPH_6NTqhNzWHijozKjT5BKuPUk8");

export async function sendResetEmail(email, code) {
  await resend.emails.send({
    from: 'delivered@resend.dev',
    to: email,
    subject: 'Code for password reset',
    html: `<p>Your reset code <strong>${code}</strong></p><p>It's valid for 10 minutes.</p>`,
  });
}
