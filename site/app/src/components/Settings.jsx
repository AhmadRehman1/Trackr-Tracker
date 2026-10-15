import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../App.jsx";
import { store } from "../lib/storage.js";
import { daysUntil } from "../lib/dates.js";
import { FAST, reveal } from "../lib/motion.js";
import UniversitySelect from "./UniversitySelect.jsx";

const TYPE_OPTIONS = [
  ["spring", "Spring weeks"],
  ["insight", "Insight days & programmes"],
  ["work", "Work experience & internships"],
  ["events", "Events"],
];

/** Settings: your name, university and emails, the app, your calendar, a new link, and deleting your tracker. */
export default function Settings() {
  const { data, setData, call } = useApp();
  const me = data?.me;
  const [note, setNote] = useState(null);
  // The form starts again from your saved settings when they change
  // elsewhere (the footer's emails switch), not after you save it here,
  // so focus stays on Save.
  const [version, setVersion] = useState(0);
  const savedHere = useRef(false);
  const frequency = me?.emailsOn === false ? "off" : me?.frequency;
  const shape = `${me?.name}|${frequency}|${(me?.types ?? []).join()}|${me?.university}`;
  useEffect(() => {
    if (savedHere.current) savedHere.current = false;
    else setVersion((v) => v + 1);
  }, [shape]);
  if (!me) return null;

  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const chosen = form.querySelector('input[name="frequency"]:checked')?.value ?? "daily";
    const types = [...form.querySelectorAll('input[name="types"]:checked')].map((c) => c.value);
    if (types.length === 0) {
      setNote({ text: "Pick at least one type.", error: true });
      return;
    }
    const body = { name: form.name.value.trim(), types, emailsOn: chosen !== "off", university: form.university.value || null };
    if (chosen !== "off") body.frequency = chosen;
    try {
      const updated = await call("PUT", "/api/me/settings", body);
      savedHere.current = true;
      setData((d) => ({ ...d, me: updated }));
      setNote({ text: "Saved" });
    } catch (err) {
      setNote({ text: err.status === 400 ? "Check the name (40 characters max) and pick at least one type." : "Couldn't save: check your connection.", error: true });
    }
  };

  return (
    <motion.section className="settings settings-panel" id="settings" aria-label="Settings" {...reveal}>
      <div className="settings-inner">
        <h2>Settings</h2>
        <form id="settings-form" onSubmit={onSubmit} key={version}>
          <label className="field">
            Your first name
            <input id="set-name" name="name" type="text" maxLength={40} autoComplete="given-name" placeholder="e.g. Sam" defaultValue={me.name ?? ""} />
          </label>
          <label className="field">
            Your university
            <UniversitySelect id="set-university" name="university" defaultValue={me.university ?? ""} />
            <span className="hint">Campus events (like &quot;Meet PwC at Durham University&quot;) only show for your university, on the site and in your emails.</span>
          </label>
          <fieldset className="field">
            <legend>Emails</legend>
            {[
              ["daily", "Daily: what's new and what's closing"],
              ["weekly", "Weekly: a roundup every Monday"],
              ["off", "Off"],
            ].map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="frequency" value={value} defaultChecked={frequency === value} /> {label}
              </label>
            ))}
            <p className="hint">Reminders for your own test and interview dates come whichever you pick (unless off).</p>
          </fieldset>
          <fieldset className="field">
            <legend>Email me about</legend>
            {TYPE_OPTIONS.map(([value, label]) => (
              <label key={value}>
                <input type="checkbox" name="types" value={value} defaultChecked={(me.types ?? []).includes(value)} /> {label}
              </label>
            ))}
          </fieldset>
          <div className="settings-actions">
            <motion.button type="submit" className="primary" whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}>
              Save
            </motion.button>
            <AnimatePresence mode="wait">
              {note && (
                <motion.span key={note.text} id="settings-note" role="status" style={note.error ? { color: "var(--alert)" } : undefined} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0, transition: FAST }} exit={{ opacity: 0 }}>
                  {note.text}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </form>
        <Install />
        <Calendar />
        <NewLink />
        <Delete />
      </div>
    </motion.section>
  );
}

let installPrompt = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
});

function Install() {
  const [canPrompt, setCanPrompt] = useState(!!installPrompt);
  useEffect(() => {
    const on = () => setCanPrompt(true);
    addEventListener("beforeinstallprompt", on);
    return () => removeEventListener("beforeinstallprompt", on);
  }, []);
  return (
    <div className="install" id="install">
      <h3>Put it on your home screen</h3>
      <p>
        On iPhone: tap Share, then <strong>Add to Home Screen</strong>. On Android: tap ⋮, then <strong>Install app</strong>. It opens straight into your tracker.
      </p>
      {canPrompt && (
        <button
          type="button"
          className="primary"
          onClick={async () => {
            if (!installPrompt) return;
            installPrompt.prompt();
            await installPrompt.userChoice.catch(() => {});
            installPrompt = null;
            setCanPrompt(false);
          }}
        >
          Install app
        </button>
      )}
    </div>
  );
}

/** Your calendar feed: Apple Calendar, Google Calendar, or a link to copy. */
function Calendar() {
  const { call, token, data } = useApp();
  const [feed, setFeed] = useState(null);
  const [all, setAll] = useState(false);
  const [note, setNote] = useState("Outlook and others: copy the link and add it as an internet calendar. Making a new link (below) stops this one.");
  useEffect(() => {
    let live = true;
    setFeed(null);
    call("POST", "/api/me/calendar").then(
      ({ url }) => live && setFeed(url),
      () => live && setNote("Couldn't get your calendar link: check your connection."),
    );
    return () => {
      live = false;
    };
  }, [call, token]);
  const link = feed ? feed + (all ? "?all=1" : "") : null;
  const webcal = link?.replace(/^https?:/, "webcal:");
  const open = data.listings.filter((l) => l.active && l.deadline && daysUntil(l.deadline) >= 0).length;
  const guard = (e) => {
    if (!link) e.preventDefault();
  };
  return (
    <div className="install" id="calendar-box">
      <h3>Add your dates to your calendar</h3>
      <p>Your test and interview dates, with a reminder at 6pm the evening before, and the dates of programmes you're tracking. Your calendar keeps it up to date.</p>
      <label className="check">
        <input type="checkbox" id="cal-all" checked={all} onChange={(e) => setAll(e.target.checked)} />{" "}
        <span>
          Also every open closing date <span id="cal-count">{open ? `(${open} now)` : ""}</span>
        </span>
      </label>
      <div className="cal-actions">
        <a className="primary" id="cal-apple" href={webcal ?? "#"} aria-disabled={!link} onClick={guard}>
          Apple Calendar
        </a>
        <a className="secondary-plain" id="cal-google" href={webcal ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` : "#"} target="_blank" rel="noopener noreferrer" aria-disabled={!link} onClick={guard}>
          Google Calendar
        </a>
        <button
          type="button"
          className="link-button"
          id="cal-copy"
          onClick={async () => {
            if (!link) return;
            try {
              await navigator.clipboard.writeText(link);
              setNote("Copied. Anyone with this link can see these dates, so keep it to yourself.");
            } catch {
              prompt("Copy your calendar link:", link);
            }
          }}
        >
          Copy link
        </button>
      </div>
      <p className="hint" id="cal-note" role="status" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

function NewLink() {
  const { call, setToken, load, changingLink } = useApp();
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const make = async () => {
    if (!confirm("Make a new link? Your current link will stop working, including on your other devices.")) return;
    changingLink.current = true;
    try {
      const { token } = await call("POST", "/api/me/rotate");
      setToken(token);
      changingLink.current = false;
      store("tracker-token-before", null);
      setDone(`${location.origin}/#t=${token}`);
      setError(null);
      // Reload with the new link, which also refreshes the offline copy.
      await load();
    } catch (err) {
      setError(err.message || "Couldn't make a new link: check your connection.");
    } finally {
      changingLink.current = false;
    }
  };
  return (
    <div className="install">
      <h3>Make a new link</h3>
      <p>If you've shared your link by mistake, make a new one. The old link stops working, including on your other devices and home screen.</p>
      <button type="button" className="secondary-plain" id="rotate-button" onClick={make}>
        Make a new link
      </button>
      <AnimatePresence>
        {(done || error) && (
          <motion.span id="rotate-note" role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FAST }}>
            {error ?? (
              <>
                Done. Bookmark <a href={done}>your new link</a> (or{" "}
                <button
                  type="button"
                  className="link-button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(done);
                      setCopied(true);
                    } catch {
                      prompt("Copy your new link:", done);
                    }
                  }}
                >
                  {copied ? "Copied" : "copy it"}
                </button>
                ); your emails will use it too. Calendar subscriptions need adding again.
              </>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

function Delete() {
  const { call } = useApp();
  const [error, setError] = useState(null);
  return (
    <div className="danger-zone">
      <h3>Delete my tracker</h3>
      <p>Removes your email, name, everything you've marked and your notes. The emails stop. This can't be undone.</p>
      <button
        type="button"
        className="secondary"
        id="delete-button"
        onClick={async () => {
          if (!confirm("Delete your tracker? Everything you've marked and your notes will be gone, and the emails stop.")) return;
          try {
            await call("DELETE", "/api/me");
            store("tracker-token", null);
            store("tracker-copy", null);
            location.replace("/#deleted");
            location.reload();
          } catch (err) {
            setError(err.message || "Couldn't delete it: check your connection.");
          }
        }}
      >
        Delete my tracker
      </button>
      {error && (
        <span id="delete-note" role="status">
          {error}
        </span>
      )}
    </div>
  );
}
