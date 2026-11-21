-- How each sign-in email went: 'smtp' (the iCloud mailbox) or 'resend', and
-- what the mail server said (its queue id, or why it refused), so an email
-- that "sent" but never arrived can be traced (GET /api/admin/link-requests).
ALTER TABLE link_requests ADD COLUMN via TEXT;
ALTER TABLE link_requests ADD COLUMN detail TEXT;
