# Tracevia account emails

Prepared for the existing Supabase project. Apply the HTML body and matching subject from `subjects.json` in Authentication → Emails. Keep the existing redirect and authentication settings.

Templates: confirmation, invite, recovery, magic_link, email_change and reauthentication. Verification links use Supabase’s `{{ .ConfirmationURL }}`; reauthentication uses `{{ .Token }}`. The logo uses table cells rather than a remote image, so it does not require the new domain to be connected or images to be downloaded. These are transactional account emails.

Status: prepared locally and visually reviewed. Dashboard access verified on 23 November 2026: this Free project uses Supabase default email delivery, and the dashboard requires custom SMTP or Pro before editing subject/body. No templates were applied and no test emails were sent. PDF report and receipt logos are implemented and visually checked; build and all 60 tests pass.
