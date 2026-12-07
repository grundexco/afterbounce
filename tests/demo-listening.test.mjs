import { test } from "node:test";
import assert from "node:assert/strict";
import { demoListeningPath } from "../lib/demo-listening.js";
test("configured guest demo works with the real local token format and preserves the hosted UUID contract",t=>{
  const mix="22222222-2222-4222-8222-222222222222",local="ab".repeat(24);
  const keys=["AFTERBOUNCE_MODE","VERCEL","NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","AFTERBOUNCE_DEMO_LINK"];
  const saved=keys.map(k=>process.env[k]);
  t.after(()=>keys.forEach((k,i)=>saved[i]===undefined?delete process.env[k]:process.env[k]=saved[i]));
  keys.forEach(k=>delete process.env[k]);
  process.env.AFTERBOUNCE_DEMO_LINK=local+"/"+mix;
  assert.equal(demoListeningPath(),"/share/"+local+"?mix="+mix);
  process.env.AFTERBOUNCE_MODE="hosted";assert.equal(demoListeningPath(),null);
  process.env.AFTERBOUNCE_DEMO_LINK=mix+"/"+mix;
  assert.equal(demoListeningPath(),"/share/"+mix+"?mix="+mix);
  process.env.AFTERBOUNCE_DEMO_LINK="https://bogus.invalid/"+mix;
  assert.equal(demoListeningPath(),null);
});
