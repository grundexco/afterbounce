"use client";
import { useEffect, useState } from "react";
import { useLocalProducerName } from "../local-profile";

export default function LocalAccount() {
  const profile = useLocalProducerName(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState(null);
  useEffect(() => setReady(true), []);
  return (
    <>
      <h1>Account</h1>
      <p className="pref-lede">
        Your producer name appears on mix notes in this local workspace.
      </p>
      <form
        className="pref-form"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            profile.saveName(editing ? draft : profile.name);
            setEditing(false);
            setResult({ message: "Producer name saved in this browser." });
          } catch (error) {
            setResult({ error: error.message });
          }
        }}
      >
        <label className="pref-field">
          Producer name
          <input
            required
            disabled={!ready}
            autoComplete="nickname"
            maxLength={60}
            value={editing ? draft : profile.name}
            onChange={(event) => {
              setEditing(true);
              setDraft(event.target.value);
              setResult(null);
            }}
          />
        </label>
        <button className="button primary" disabled={!ready}>
          Save producer name
        </button>
        {result && (
          <p className="pref-result" role={result.error ? "alert" : "status"}>
            {result.error || result.message}
          </p>
        )}
      </form>
    </>
  );
}
