"use client";

import { useEffect, useState } from "react";
import { contactKey } from "./request";

export default function ContactDetails({ owner }) {
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(contactKey(owner)) || "null",
      );
      if (saved) {
        setPhone(saved.phone || "");
        setEmail(saved.email || "");
      }
    } catch {
      setNotice("Contact details are unavailable in this tab.");
    }
  }, [owner]);
  function save(e) {
    e.preventDefault();
    const clean = { phone: phone.trim(), email: email.trim() };
    try {
      if (clean.phone || clean.email) {
        sessionStorage.setItem(contactKey(owner), JSON.stringify(clean));
        setNotice("Saved in this tab only.");
      } else {
        sessionStorage.removeItem(contactKey(owner));
        setNotice("Contact details removed.");
      }
    } catch {
      setNotice("Unable to save. Check your browser storage settings.");
    }
  }
  return (
    <details className="account-contacts">
      <summary>Optional contact details</summary>
      <p id="contact-scope">
        For your reference in this tab only. These details stay off your profile
        and can’t be used to sign in or recover your account. Clear both fields
        and save to remove them.
      </p>
      <form
        className="auth-form"
        method="post"
        onSubmit={save}
        aria-describedby="contact-scope"
        autoComplete="off"
      >
        <label>
          Phone number
          <input
            type="tel"
            inputMode="tel"
            maxLength={32}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label>
          Backup email
          <input
            type="email"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button className="auth-action">Save in this tab</button>
        <span role="status">{notice}</span>
      </form>
    </details>
  );
}
