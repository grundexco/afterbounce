import assert from "node:assert/strict";
import test from "node:test";
import { blankProfile, profileValues } from "../lib/producer-profile.mjs";
import {
  profileImageBytes,
  profileImageUrl,
} from "../lib/profile-image-server.mjs";

const pixel =
  "data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCDAJPP/9k=";

test("normalized profile artwork survives database transport without changing bytes", () => {
  const draft = {
    ...blankProfile("Signal"),
    avatar_image: pixel,
    banner_image: pixel,
  };
  const valid = profileValues(draft);
  for (const field of ["avatar_image", "banner_image"]) {
    assert.equal(profileImageUrl(profileImageBytes(valid[field])), pixel);
  }
});

test("removal and omission have different meanings for older clients", () => {
  const draft = blankProfile("Signal");
  delete draft.avatar_image;
  draft.banner_image = "";
  const valid = profileValues(draft);
  assert.equal(Object.hasOwn(valid, "avatar_image"), false);
  assert.equal(valid.banner_image, null);
  assert.equal(profileImageBytes(valid.banner_image), null);
});

test("invalid, external and oversized artwork is rejected", () => {
  const draft = blankProfile("Signal");
  for (const image of [
    "https://example.com/image.jpg",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/jpeg;base64,invalid!",
    "data:image/jpeg;base64,QUJDRA==",
    "data:image/jpeg;base64," + "A".repeat(131076),
  ]) {
    assert.throws(() => profileValues({ ...draft, avatar_image: image }));
  }
});
