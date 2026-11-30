import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sourceUrl = new URL("../public/index.html", import.meta.url);

test("FUL454 reports successful signup and login events to the EAM Center endpoint", async () => {
  const source = await readFile(sourceUrl, "utf8");
  assert.match(source, /const EAM_ACTIVITY_ENDPOINT="https:\/\/center\.eckson\.workers\.dev\/api\/events"/);
  assert.match(source, /async function reportEamActivity\(eventType,accessToken\)/);
  assert.match(source, /"Authorization":"Bearer "\+accessToken/);
  assert.match(source, /action:"system_activity_ingest"/);
  assert.match(source, /app_name:"PROJECT FUL454"/);
  assert.match(source, /event_type:eventType/);

  const signup = source.match(/async function signUp\(\)\{[\s\S]*?\}\nasync function ensureProfile/);
  const signin = source.match(/async function signIn\(\)\{[\s\S]*?\}\nasync function signOut/);
  assert.ok(signup, "signup flow must exist");
  assert.ok(signin, "login flow must exist");
  assert.match(signup[0], /if\(data\.session\)[\s\S]*?reportEamActivity\('register',data\.session\.access_token\)/);
  assert.match(signup[0], /ful454_registration_pending:true/);
  assert.match(signin[0], /reportEamActivity\('login',data\.session\.access_token\)/);
  assert.match(signin[0], /ful454_registration_pending===true[\s\S]*?reportEamActivity\('register',data\.session\.access_token\)/);
});

test("Center activity payload never contains passwords, refresh tokens or client identity claims", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const reporter = source.match(/async function reportEamActivity\(eventType,accessToken\)\{[\s\S]*?\n\}/);
  assert.ok(reporter, "reporter implementation must exist");
  assert.match(reporter[0], /body:JSON\\.stringify\\(\\{action:"system_activity_ingest",app_name:"PROJECT FUL454",event_type:eventType\\}\\)/);
  assert.doesNotMatch(reporter[0], /password|refresh_token|user_email|user_name/i);
  assert.match(reporter[0], /catch\(error\)[\s\S]*?console\.warn/);
});
