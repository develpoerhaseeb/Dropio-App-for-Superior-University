import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.core.config import settings

logger = logging.getLogger("campusride.email")


def send_otp_email(email: str, code: str) -> bool:
    """Send OTP email using configured EMAIL_BACKEND (console or smtp).

    Plain text and clean HTML format:
    "Your verification code is {code}. It expires in 10 minutes."
    """
    text_content = f"Your verification code is {code}. It expires in 10 minutes."
    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Your Verification Code</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; margin: 0; padding: 24px;">
  <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 8px; padding: 32px; border: 1px solid #e4e4e7;">
    <h2 style="margin-top: 0; color: #18181b;">Campus Rides</h2>
    <p style="font-size: 16px; color: #3f3f46;">Your verification code is:</p>
    <div style="font-size: 32px; font-weight: bold; letter-spacing: 4px; color: #0284c7; padding: 12px 0;">{code}</div>
    <p style="font-size: 14px; color: #71717a;">It expires in 10 minutes.</p>
  </div>
</body>
</html>"""

    if settings.EMAIL_BACKEND == "smtp":
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = "Your Campus Rides Verification Code"
            msg["From"] = settings.SMTP_FROM
            msg["To"] = email

            part1 = MIMEText(text_content, "plain")
            part2 = MIMEText(html_content, "html")
            msg.attach(part1)
            msg.attach(part2)

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
                if settings.SMTP_TLS:
                    server.starttls()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.sendmail(settings.SMTP_FROM, [email], msg.as_string())
            logger.info("Sent verification email via SMTP to %s", email)
            return True
        except Exception as exc:
            logger.error("Failed to send verification email via SMTP to %s: %s", email, exc)
            return False
    else:
        # Console backend prints to log
        logger.info(
            "Sending verification email to %s: %s", email, text_content
        )
        print(f"EMAIL [console] to {email}: {text_content}", flush=True)
        return True

