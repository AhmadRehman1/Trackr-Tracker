-- Summer and off-cycle internships and placement years are now listed, as
-- two new email types. People who were on "everything" (no saved choice)
-- signed up when that meant spring weeks, insight days, work experience and
-- events, so they keep exactly those until they tick the new ones in
-- Settings. Anyone who signs up from now on starts with all six.
UPDATE people SET email_types = '["spring","insight","work","events"]' WHERE email_types IS NULL;
