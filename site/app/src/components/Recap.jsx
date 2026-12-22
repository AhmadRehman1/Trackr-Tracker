import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { reducedMotion } from "../lib/motion.jsx";
import { drawSeason, SIZE } from "../lib/recap.js";

// "Share your season": a picture of how it's going (lib/recap.js), drawn
// here on the device. Sharing hands the picture to the phone's own share
// sheet; elsewhere it's saved as a file. It names no firms.

const FILE = "my-season.png";
/** "2026/27", turning over in August. */
export const season = (now = new Date()) => {
  const y = now.getFullYear() - (now.getMonth() < 7 ? 1 : 0);
  return `${y}/${String(y + 1).slice(2)}`;
};

export default function Recap({ data, onClose }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const [file, setFile] = useState(null);
  const [note, setNote] = useState("");
  const title = `My ${season()} applications`;

  useLayoutEffect(() => {
    dialog.current.showModal();
    document.documentElement.classList.add("assistant-locked");
    return () => document.documentElement.classList.remove("assistant-locked");
  }, []);
  useEffect(() => {
    let gone = false;
    const draw = async () => {
      // The words are in the site's own typeface, so it has to be here first.
      await Promise.all([document.fonts.load('600 80px "Mona Sans"'), document.fonts.load('500 34px "Mona Sans"')]).catch(() => {});
      if (gone) return;
      drawSeason(canvas.current.getContext("2d"), { progress: data.progress, title });
      canvas.current.toBlob((blob) => !gone && blob && setFile(new File([blob], FILE, { type: "image/png" })), "image/png");
    };
    draw();
    return () => (gone = true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    const done = () => (dialog.current?.close(), onClose());
    if (reducedMotion()) return done();
    dialog.current.classList.add("is-closing");
    setTimeout(done, 240);
  };
  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  const share = async () => {
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name !== "AbortError") setNote("That didn’t open. Save the picture and share it from your photos.");
    }
  };
  const save = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = FILE;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setNote("Saved to your downloads.");
  };
  return (
    <dialog
      ref={dialog}
      className="invite recap"
      aria-labelledby="recap-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="invite-bar">
        <h2 id="recap-title">Share your season</h2>
        <button type="button" className="assistant-close" onClick={close}>
          Close<span className="visually-hidden"> Share your season</span>
        </button>
      </div>
      <div className="invite-body">
        <p className="invite-intro">Your own skyline: a tower for each application, taller the further it got. It names no firms.</p>
        <canvas ref={canvas} width={SIZE[0]} height={SIZE[1]} role="img" aria-label={`${title}, as a skyline`} />
        <div className="invite-actions">
          {canShare && (
            <button type="button" className="button press" onClick={share}>
              Share the picture
            </button>
          )}
          <button type="button" className={canShare ? "button quiet press" : "button press"} disabled={!file} onClick={save}>
            Save the picture
          </button>
        </div>
        <p className="hint" role="status">
          {note || "An offer counts as an interview too. Rejected ones count as applications only: how far they got isn’t kept."}
        </p>
      </div>
    </dialog>
  );
}
