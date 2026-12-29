import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { store } from "../lib/storage.js";
import { daysUntil } from "../lib/dates.js";
import { EMAIL_TYPES, FREQUENCY_OPTIONS, YEARS, pickType, typePicked } from "../lib/constants.js";
import { SECTORS } from "../lib/sectors.js";
import UniversitySelect from "./UniversitySelect.jsx";

/** Settings: your name, university, year and emails, the app, your calendar, a new link, and deleting your tracker. */
export default function Settings() {
  const { data, setData, call, setSettingsOpen } = useApp();
  const me = data?.me;
  const [note, setNote] = useState(null);
  // Something changed since the last save, so the save bar says so.
  const [dirty, setDirty] = useState(false);
  // The form starts again from your saved settings when they change
  // elsewhere (the footer's emails switch), not after you save it here,
  // so focus stays on Save.
  const [version, setVersion] = useState(0);
  const savedHere = useRef(false);
  const frequency = me?.emailsOn === false ? "off" : me?.frequency;
  const shape = `${me?.shareTimings}|${me?.name}|${frequency}|${(me?.types ?? []).join()}|${me?.university}|${me?.year}|${(me?.sectors ?? []).join()}`;
  useEffect(() => {
    if (savedHere.current) savedHere.current = false;
    else {
      setVersion((v) => v + 1);
      setDirty(false);
    }
  }, [shape]);
  if (!me) return null;

  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const chosen = form.querySelector('input[name="frequency"]:checked')?.value ?? "daily";
    const types = EMAIL_TYPES.reduce((all, t) => pickType(all, t, !!form.querySelector(`input[name="types"][value="${t.id}"]:checked`)), []);
    if (types.length === 0) {
      setNote({ text: "Pick at least one type.", error: true });
      return;
    }
    const sectors = SECTORS.map((s) => s.id).filter((id) => form.querySelector(`input[name="sectors"][value="${id}"]:checked`));
    if (sectors.length === 0) {
      setNote({ text: "Pick at least one list.", error: true });
      return;
    }
    const body = { name: form.name.value.trim(), types, sectors, emailsOn: chosen !== "off", university: form.university.value || null, year: form.year.value || null, shareTimings: form.shareTimings.checked };
    if (chosen !== "off") body.frequency = chosen;
    try {
      const updated = await call("PUT", "/api/me/settings", body);
      savedHere.current = true;
      setData((d) => ({ ...d, me: updated }));
      setDirty(false);
      setNote({ text: "Saved" });
    } catch (err) {
      setNote({ text: err.status === 400 ? "Check the name (40 characters max) and pick at least one type." : "Couldn’t save: check your connection.", error: true });
    }
  };

  return (
    <section className="settings settings-panel" id="settings" aria-label="Settings">
      <div className="settings-inner">
        <div className="settings-head">
          <h2>Settings</h2>
          <button
            type="button"
            className="link-button settings-close"
            onClick={() => {
              setSettingsOpen(false);
              document.getElementById("gear")?.focus();
            }}
          >
            Close settings
          </button>
        </div>
        <form
          id="settings-form"
          onSubmit={onSubmit}
          key={version}
          onInput={() => {
            setDirty(true);
            setNote(null);
          }}
        >
          {/* About you: who the greeting is for, and which campus events you see. */}
          <div className="set-group">
            <div className="set-group-head">
              <h3>About you</h3>
              <p>For your greeting, and the campus events you see.</p>
            </div>
            <div className="set-group-body">
              <div className="set-pair">
                <label className="field">
                  Your first name
                  <input id="set-name" name="name" type="text" maxLength={40} autoComplete="given-name" placeholder="e.g. Sam" defaultValue={me.name ?? ""} />
                </label>
                <label className="field">
                  Your year
                  <select id="set-year" name="year" defaultValue={me.year ?? ""}>
                    <option value="">Not chosen</option>
                    {YEARS.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                Your university
                <UniversitySelect id="set-university" name="university" defaultValue={me.university ?? ""} />
                <span className="hint">Campus events (like “Meet PwC at Durham University”) only show for your university, on the site and in your emails.</span>
              </label>
            </div>
          </div>
          <fieldset className="set-group">
            <div className="set-group-head">
              <legend>Emails</legend>
              <p>Reminders for your own test and interview dates come whichever you pick, unless emails are off.</p>
            </div>
            <div className="set-group-body onb-options two">
              {FREQUENCY_OPTIONS.map((o) => (
                <label className="onb-option" key={o.id}>
                  <input type="radio" name="frequency" value={o.id} defaultChecked={frequency === o.id} />
                  <span className="onb-text">
                    <strong>{o.label}</strong>
                    <span>{o.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="set-group" id="set-sectors">
            <div className="set-group-head">
              <legend>Your lists</legend>
              <p>Tick as many as you like: your tracker and your emails cover these and nothing else. What you’re already tracking stays.</p>
            </div>
            <div className="set-group-body onb-options two">
              {SECTORS.map((s) => (
                <label className="onb-option" key={s.id}>
                  <input type="checkbox" name="sectors" value={s.id} defaultChecked={(me.sectors ?? []).includes(s.id)} />
                  <span className="onb-text">
                    <strong>{s.label}</strong>
                    <span>{s.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="set-group">
            <div className="set-group-head">
              <legend>What you’re applying for</legend>
              <p>Your list opens on these and your emails only cover them. The first three also bring internships that take first years.</p>
            </div>
            <div className="set-group-body onb-options two">
              {EMAIL_TYPES.map((t) => (
                <label className="onb-option" key={t.id}>
                  <input type="checkbox" name="types" value={t.id} defaultChecked={typePicked(t, me.types ?? [])} />
                  <span className="onb-text">
                    <strong>{t.label}</strong>
                    <span>{t.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {/* Off unless you turn it on (site/src/timings.js). */}
          <fieldset className="set-group" id="set-timings">
            <div className="set-group-head">
              <legend>How long firms take to reply</legend>
              <p>Hardly any firm says. Between us, we can.</p>
            </div>
            <div className="set-group-body onb-options">
              <label className="onb-option">
                <input type="checkbox" name="shareTimings" defaultChecked={!!me.shareTimings} />
                <span className="onb-text">
                  <strong>Share when my applications move on</strong>
                  <span>From now on we note the date you mark each stage. A firm’s usual reply time shows once at least 5 people have shared one, and never says whose. Turn this off and your dates are deleted.</span>
                </span>
              </label>
            </div>
          </fieldset>
          {/* Stays at the foot of the screen while you scroll the form. */}
          <div className={`settings-actions${dirty ? " is-dirty" : ""}`}>
            <button type="submit" className="primary lift">
              Save changes
            </button>
            {note ? (
              <span key={note.text} id="settings-note" className="a-fade" role="status" style={note.error ? { color: "var(--alert)" } : undefined}>
                {note.text}
              </span>
            ) : (
              dirty && <span className="settings-unsaved a-fade">Unsaved changes</span>
            )}
          </div>
        </form>
        {/* The app, your calendar and your link as rows of one card; deleting kept apart, at the foot. */}
        <div className="set-group">
          <div className="set-group-head">
            <h3>Your tracker, elsewhere</h3>
            <p>On your phone’s home screen, in your calendar, and the private link that opens it.</p>
          </div>
          <div className="set-group-body settings-tools">
            <Install />
            <Calendar />
            <NewLink />
          </div>
        </div>
        <Delete />
      </div>
    </section>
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
  const [note, setNote] = useState("Outlook and others: copy the link and add it as an internet calendar. Making a new link stops this one.");
  useEffect(() => {
    let live = true;
    setFeed(null);
    call("POST", "/api/me/calendar").then(
      ({ url }) => live && setFeed(url),
      () => live && setNote("Couldn’t get your calendar link: check your connection."),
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
      <p>Your test and interview dates, with a reminder at 6pm the evening before, and the dates of programmes you’re tracking. Your calendar keeps it up to date.</p>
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
      setError(err.message || "Couldn’t make a new link: check your connection.");
    } finally {
      changingLink.current = false;
    }
  };
  return (
    <div className="install">
      <h3>Make a new link</h3>
      <p>If you’ve shared your link by mistake, make a new one. The old link stops working, including on your other devices and home screen.</p>
      <button type="button" className="secondary-plain" id="rotate-button" onClick={make}>
        Make a new link
      </button>
        {(done || error) && (
          <span id="rotate-note" className="a-fade" role="status" aria-live="polite">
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
          </span>
        )}
    </div>
  );
}

function Delete() {
  const { call } = useApp();
  const [error, setError] = useState(null);
  return (
    <div className="danger-zone">
      <h3>Delete my tracker</h3>
      <p>Removes your email, name, everything you’ve marked and your notes. The emails stop. This can’t be undone.</p>
      <button
        type="button"
        className="secondary"
        id="delete-button"
        onClick={async () => {
          if (!confirm("Delete your tracker? Everything you’ve marked and your notes will be gone, and the emails stop.")) return;
          try {
            await call("DELETE", "/api/me");
            // Nothing of it stays on this device either: the unsaved changes hold notes.
            for (const kept of ["tracker-token", "tracker-token-before", "tracker-copy", "tracker-outbox"]) store(kept, null);
            location.replace("/#deleted");
            location.reload();
          } catch (err) {
            setError(err.message || "Couldn’t delete it: check your connection.");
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
