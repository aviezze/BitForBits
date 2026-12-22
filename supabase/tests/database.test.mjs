// Runs every migration on PGlite (Postgres compiled to WebAssembly) with
// small stand-ins for Supabase's auth and storage schemas, then checks who can
// read and change what. Run with: npm run test:db
//
// --fresh: start like a new Supabase project, which no longer gives the API
// roles access to tables in public by default.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const fresh = process.argv.includes("--fresh");
const db = new PGlite();

await db.exec(`
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  ${fresh ? "" : "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;"}
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;

  CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;

  CREATE SCHEMA storage;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  GRANT ALL ON storage.objects TO anon, authenticated, service_role;
  CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
    $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`);

const dir = fileURLToPath(new URL("../migrations/", import.meta.url));
for (const f of readdirSync(dir).sort()) {
  await db.exec(readFileSync(dir + f, "utf8"));
}
console.log(`Checking the rules${fresh ? " (fresh project)" : ""}:`);

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`);
};
// Run SQL as a signed-in user, inside a transaction so settings don't leak.
async function as(uid, sql, params = []) {
  await db.exec("BEGIN");
  try {
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)", [uid]);
    await db.exec("SET LOCAL ROLE authenticated");
    const r = await db.query(sql, params);
    await db.exec("COMMIT");
    return { rows: r.rows, affected: r.affectedRows ?? 0 };
  } catch (e) {
    await db.exec("ROLLBACK");
    return { error: e.message };
  }
}
// Run SQL as a role with no signed-in user (anon, or the server's service_role).
async function asRole(role, sql, params = []) {
  await db.exec("BEGIN");
  try {
    await db.exec(`SET LOCAL ROLE ${role}`);
    const r = await db.query(sql, params);
    await db.exec("COMMIT");
    return { rows: r.rows, affected: r.affectedRows ?? 0 };
  } catch (e) {
    await db.exec("ROLLBACK");
    return { error: e.message };
  }
}
async function signUp(email) {
  try {
    const r = await db.query("INSERT INTO auth.users (email) VALUES ($1) RETURNING id", [email]);
    return { id: r.rows[0].id };
  } catch (e) { return { error: e.message }; }
}

// --- Sign-up rules
const outsider = await signUp("someone@gmail.com");
check("non-BITS email cannot sign up", !!outsider.error, outsider.error);
const a = (await signUp("f20240001@pilani.bits-pilani.ac.in")).id;
const b = (await signUp("f20240002@pilani.bits-pilani.ac.in")).id;
const op = (await signUp("aarceus048@gmail.com")).id;
const au = (await signUp("f20251225@pilani.bits-pilani.ac.in")).id;
check("BITS emails and operator can sign up", !!(a && b && op && au));
const roles = (await db.query("SELECT email, role, authority_hostel FROM public.profiles ORDER BY email")).rows;
check("roles assigned on sign-up",
  roles.find(r => r.email.startsWith("aarceus"))?.role === "operator" &&
  roles.find(r => r.email.startsWith("f20251225"))?.authority_hostel === "Vishwakarma" &&
  roles.find(r => r.email.startsWith("f20240001"))?.role === "student");

// --- Upload limits on the bucket itself
const bucket = (await db.query("SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'complaint-files'")).rows[0];
check("attachments bucket is private, 5 MB max, JPG/PNG/WebP/PDF only",
  bucket?.public === false && Number(bucket?.file_size_limit) === 5 * 1024 * 1024 &&
  [...(bucket?.allowed_mime_types ?? [])].sort().join() === "application/pdf,image/jpeg,image/png,image/webp",
  JSON.stringify(bucket));

// --- Profile rules
let r = await as(a, "UPDATE public.profiles SET role = 'operator' WHERE id = $1", [a]);
check("student cannot make themselves operator", !!r.error, r.error);
r = await as(a, "UPDATE public.profiles SET authority_hostel = 'Vishwakarma' WHERE id = $1", [a]);
check("student cannot set an authority hostel", !!r.error, r.error);
r = await as(a, "UPDATE public.profiles SET full_name = 'A', student_hostel = 'Vishwakarma', notifications_enabled = false WHERE id = $1", [a]);
check("student can update name, hostel, notifications", r.affected === 1, r.error);
r = await as(a, "SELECT role FROM public.profiles WHERE id = $1", [a]);
check("student can still read own profile", r.rows?.[0]?.role === "student", r.error);
r = await as(a, "INSERT INTO public.profiles (id, email, role) VALUES (gen_random_uuid(), 'x@y', 'operator')");
check("student cannot insert profiles", !!r.error, r.error);

// --- Complaints, files, updates
r = await as(a, "INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel) VALUES ($1,'Fan','Fan broken','Electrical','Vishwakarma','Vishwakarma') RETURNING id", [a]);
const cid = r.rows?.[0]?.id;
check("student can create a complaint", !!cid, r.error);
const path = `${cid}/123-photo.png`;
r = await as(a, "INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('complaint-files', $1, $2, $3) RETURNING id", [path, a, a]);
check("student can upload to own complaint (with RETURNING)", !!r.rows?.length, r.error);
r = await as(b, "INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('complaint-files', $1, $2, $3)", [`${cid}/evil.png`, b, b]);
check("other student cannot upload to someone else's complaint", !!r.error, r.error);
r = await as(a, "INSERT INTO public.complaint_files (complaint_id, file_name, file_path, file_size, file_type) VALUES ($1,'photo.png',$2,10,'image/png')", [cid, path]);
check("student can record the file", r.affected === 1, r.error);

const seen = async uid => (await as(uid, "SELECT count(*)::int AS n FROM storage.objects WHERE bucket_id = 'complaint-files'")).rows?.[0]?.n;
check("other student cannot see the file", (await seen(b)) === 0);
check("owner, operator and hostel authority can see the file",
  (await seen(a)) === 1 && (await seen(op)) === 1 && (await seen(au)) === 1);

r = await as(b, "INSERT INTO public.complaint_updates (complaint_id, authority_id, comment, new_status) VALUES ($1,$2,'Fixed!','resolved')", [cid, b]);
check("student cannot post an authority update", !!r.error, r.error);
r = await as(au, "INSERT INTO public.complaint_updates (complaint_id, authority_id, comment, new_status) VALUES ($1,$2,'On it','in-progress')", [cid, au]);
check("hostel authority can post an update", r.affected === 1, r.error);
r = await as(op, "INSERT INTO public.complaint_updates (complaint_id, authority_id, comment, new_status) VALUES ($1,$2,'Noted','in-progress')", [cid, op]);
check("operator can post an update", r.affected === 1, r.error);
r = await as(a, "UPDATE public.complaints SET ai_summary = 'x' WHERE id = $1", [cid]);
check("student cannot change AI fields of own complaint", !!r.error || r.affected === 0, r.error);

// --- What a student may fill in when creating a complaint
const mk = (extraCols, extraVals) =>
  `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel${extraCols})
   VALUES ($1, 'Tap', 'Tap leaking', 'Plumbing', 'Vishwakarma', 'Vishwakarma'${extraVals})`;
r = await as(a, mk(", ai_summary, assigned_department, ai_classification_confidence, ai_processed_at", ", 'fake', 'Electrical', 99, now()"), [a]);
check("student cannot create a complaint with AI results filled in", !!r.error, r.error);
r = await as(a, mk(", status", ", 'resolved'"), [a]);
check("student cannot create a complaint already marked resolved", !!r.error, r.error);
r = await as(a, mk(", created_at", ", now() - interval '1 year'"), [a]);
check("student cannot backdate a complaint", !!r.error, r.error);
r = await as(a, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                 VALUES ($1, 'Tap', 'Tap leaking', 'Plumbing', 'Vishwakarma', 'Budh')`, [a]);
check("student cannot send a complaint to another hostel", !!r.error, r.error);
r = await as(a, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                 VALUES ($1, 'Tap', 'Tap leaking', 'Plumbing', 'Budh', 'Budh')`, [a]);
check("student cannot file under a hostel that isn't theirs", !!r.error, r.error);
r = await as(a, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                 VALUES ($1, repeat('x', 101), 'd', 'Plumbing', 'Vishwakarma', 'Vishwakarma')`, [a]);
check("title longer than 100 characters is refused", !!r.error, r.error);
r = await as(a, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                 VALUES ($1, 't', repeat('x', 1001), 'Plumbing', 'Vishwakarma', 'Vishwakarma')`, [a]);
check("description longer than 1000 characters is refused", !!r.error, r.error);

// --- Wardens and operators may only change the status
for (const [who, uid] of [["warden", au], ["operator", op]]) {
  r = await as(uid, "UPDATE public.complaints SET description = 'rewritten' WHERE id = $1", [cid]);
  check(`${who} cannot rewrite the student's text`, !!r.error || r.affected === 0, r.error);
  r = await as(uid, "UPDATE public.complaints SET user_id = $2 WHERE id = $1", [cid, b]);
  check(`${who} cannot move the complaint to another student`, !!r.error || r.affected === 0, r.error);
  r = await as(uid, "UPDATE public.complaints SET ai_summary = 'fake' WHERE id = $1", [cid]);
  check(`${who} cannot change AI results`, !!r.error || r.affected === 0, r.error);
  r = await as(uid, "UPDATE public.complaints SET status = 'in-progress' WHERE id = $1", [cid]);
  check(`${who} can still change the status`, r.affected === 1, r.error);
}

// --- Operators post updates only under their own account
r = await as(op, "INSERT INTO public.complaint_updates (complaint_id, authority_id, comment, new_status) VALUES ($1,$2,'As warden','resolved')", [cid, au]);
check("operator cannot post an update under someone else's name", !!r.error, r.error);

// --- Role lookup only answers about yourself
r = await asRole("anon", "SELECT public.get_user_role($1) AS role", [op]);
check("signed-out visitor cannot look up roles", !!r.error || r.rows?.[0]?.role == null, r.error ?? JSON.stringify(r.rows));
r = await as(a, "SELECT public.get_user_role($1) AS role", [op]);
check("student cannot look up someone else's role", !r.error && r.rows?.[0]?.role == null, r.error ?? JSON.stringify(r.rows));
r = await as(a, "SELECT public.get_user_role($1) AS role", [a]);
check("student can still look up their own role", r.rows?.[0]?.role === "student", r.error);

// --- Events still work as the app expects
r = await as(au, "INSERT INTO public.events (title, description, location, event_date, created_by) VALUES ('Talk','d','LTC', now(), $1) RETURNING id", [au]);
const eid = r.rows?.[0]?.id;
check("warden can create an event", !!eid, r.error);
r = await as(a, "INSERT INTO public.events (title, description, location, event_date, created_by) VALUES ('Fake','d','LTC', now(), $1)", [a]);
check("student cannot create an event", !!r.error, r.error);
r = await as(au, "UPDATE public.events SET title = 'changed' WHERE id = $1", [eid]);
check("nobody can edit events through the API", !!r.error || r.affected === 0, r.error);
r = await as(op, "DELETE FROM public.events WHERE id = $1", [eid]);
check("operator can delete an event", r.affected === 1, r.error);

// --- Table access the app needs (fails on a fresh project without grants)
r = await as(a, "SELECT id FROM public.complaints");
check("student can list own complaints", r.rows?.length === 1, r.error);
r = await as(b, "SELECT id FROM public.complaints");
check("other student sees no complaints", r.rows?.length === 0, r.error);
r = await as(a, "SELECT id FROM public.events");
check("signed-in user can read events", !!r.rows, r.error);
r = await as(a, "SELECT id FROM public.complaint_updates WHERE complaint_id = $1", [cid]);
check("student can read updates on own complaint", r.rows?.length === 2, r.error);
r = await asRole("service_role", "UPDATE public.complaints SET ai_summary = 'Fan broken', assigned_department = 'Electrical' WHERE id = $1", [cid]);
check("server can save AI results", r.affected === 1, r.error);
r = await asRole("service_role", "SELECT user_id FROM public.complaints WHERE id = $1", [cid]);
check("server can read the complaint", r.rows?.length === 1, r.error);
r = await asRole("anon", "SELECT count(*) FROM public.complaints");
check("signed-out visitor cannot read complaints", !!r.error || r.rows?.[0]?.count == 0, r.error);
r = await asRole("anon", "SELECT count(*) FROM public.profiles");
check("signed-out visitor cannot read profiles", !!r.error || r.rows?.[0]?.count == 0, r.error);
r = await as(op, "DELETE FROM public.complaint_updates WHERE complaint_id = $1", [cid]);
check("operator can delete updates", r.affected === 2, r.error);

// --- An attachment record must point into the complaint's own folder
await as(b, "UPDATE public.profiles SET student_hostel = 'Budh' WHERE id = $1", [b]);
r = await as(b, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                 VALUES ($1, 'Wifi', 'No wifi', 'Internet', 'Budh', 'Budh') RETURNING id`, [b]);
const cidB = r.rows?.[0]?.id;
check("second student can create a complaint in their own hostel", !!cidB, r.error);
r = await as(b, "INSERT INTO public.complaint_files (complaint_id, file_name, file_path, file_size, file_type) VALUES ($1,'x.png',$2,10,'image/png')", [cidB, path]);
check("student cannot record another complaint's file as their own", !!r.error, r.error);
check("so the other student still cannot see that file", (await seen(b)) === 0);
r = await as(b, "INSERT INTO public.complaint_files (complaint_id, file_name, file_path, file_size, file_type) VALUES ($1,'y.png',$2,10,'image/png')", [cidB, `${cidB}/1-y.png`]);
check("student can record a file in their own complaint's folder", r.affected === 1, r.error);

// --- Limits on files and complaints
let okUploads = 0;
for (let i = 2; i <= 6; i++) {
  r = await as(a, "INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('complaint-files', $1, $2, $3)", [`${cid}/${i}-p.png`, a, a]);
  if (!r.error) okUploads++;
}
check("at most 5 uploads per complaint (4 more allowed after the first, 6th refused)", okUploads === 4, `${okUploads} extra uploads allowed`);
let okRows = 0;
for (let i = 2; i <= 6; i++) {
  r = await as(a, "INSERT INTO public.complaint_files (complaint_id, file_name, file_path, file_size, file_type) VALUES ($1,'p.png',$2,10,'image/png')", [cid, `${cid}/${i}-p.png`]);
  if (!r.error) okRows++;
}
check("at most 5 attachment records per complaint", okRows === 4, `${okRows} extra records allowed`);
let made = 1; // cidB already exists
for (let i = 0; i < 12; i++) {
  r = await as(b, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                   VALUES ($1, 'c', 'd', 'Other', 'Budh', 'Budh')`, [b]);
  if (!r.error) made++;
}
check("at most 10 complaints per student per day", made === 10, `${made} complaints made`);

// --- Sign-up: no "+" tags, so one inbox can't make many accounts
let su = await signUp("f20240009+2@pilani.bits-pilani.ac.in");
check("BITS address with a + tag cannot sign up", /\+ tag/.test(su.error ?? ""), su.error);
su = await signUp("john.doe@pilani.bits-pilani.ac.in");
check("staff-style address with a dot can sign up", !!su.id, su.error);
su = await signUp("F20240010@PILANI.BITS-PILANI.AC.IN");
check("capitalised BITS address can sign up", !!su.id, su.error);

// --- Offensive language is refused by the database too
const tryTitle = t => as(a, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                              VALUES ($1, $2, 'details', 'Other', 'Vishwakarma', 'Vishwakarma')`, [a, t]);
r = await tryTitle("this is shit");
check("abusive title is refused", /offensive/.test(r.error ?? ""), r.error);
r = await as(a, `INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel)
                 VALUES ($1, 'Warden', 'the caretaker is a BHENCHOD', 'Other', 'Vishwakarma', 'Vishwakarma')`, [a]);
check("abusive description is refused, any case", /offensive/.test(r.error ?? ""), r.error);
r = await tryTitle("Fan 2 saal se kharab hai");
check("normal Hinglish complaint is accepted", r.affected === 1, r.error);
r = await as(a, "SELECT public.contains_offensive_language('Water leaking near the Gandhi bhawan washroom') AS bad");
check("words that only contain a bad word are fine (Gandhi)", r.rows?.[0]?.bad === false, r.error);

// --- Status change and comment are saved together
r = await as(au, "SELECT * FROM public.add_complaint_update($1, 'resolved', '  Fan replaced  ')", [cid]);
let st = (await db.query("SELECT status FROM public.complaints WHERE id = $1", [cid])).rows[0].status;
check("warden changes status and comment in one call",
  !r.error && st === "resolved" && r.rows?.[0]?.old_status === "in-progress" && r.rows?.[0]?.comment === "Fan replaced" && r.rows?.[0]?.authority_id === au,
  r.error || JSON.stringify(r.rows));
r = await as(a, "SELECT * FROM public.add_complaint_update($1, 'pending', 'reopen')", [cid]);
st = (await db.query("SELECT status FROM public.complaints WHERE id = $1", [cid])).rows[0].status;
const nUpd = async () => (await db.query("SELECT count(*)::int AS n FROM public.complaint_updates WHERE complaint_id = $1", [cid])).rows[0].n;
const before = await nUpd();
check("student cannot use it on their own complaint", /cannot update/.test(r.error ?? "") && st === "resolved", r.error);
const cidBudh = (await db.query("SELECT id FROM public.complaints WHERE student_hostel = 'Budh' LIMIT 1")).rows[0].id;
r = await as(au, "SELECT * FROM public.add_complaint_update($1, 'resolved', 'not mine')", [cidBudh]);
check("warden cannot update another hostel's complaint", /not found/.test(r.error ?? ""), r.error);
r = await as(au, "SELECT * FROM public.add_complaint_update($1, 'in-progress', '   ')", [cid]);
check("empty comment is refused, nothing changes", /comment/.test(r.error ?? "") && (await nUpd()) === before, r.error);
r = await as(au, "SELECT * FROM public.add_complaint_update($1, 'done', 'typo status')", [cid]);
st = (await db.query("SELECT status FROM public.complaints WHERE id = $1", [cid])).rows[0].status;
check("bad status fails and leaves no comment behind", !!r.error && st === "resolved" && (await nUpd()) === before, r.error);
r = await as(op, "SELECT * FROM public.add_complaint_update($1, 'in-progress', 'Reopened by admin')", [cid]);
check("operator can use it on any complaint", !r.error && r.rows?.[0]?.new_status === "in-progress", r.error);
r = await as(a, "SELECT count(*)::int AS n FROM public.complaint_updates WHERE complaint_id = $1", [cid]);
check("student can read the updates on their complaint", r.rows?.[0]?.n === before + 1, r.error || JSON.stringify(r.rows));

// --- Operator can clean up a complaint's files, nobody else can
r = await as(a, "INSERT INTO public.complaints (user_id, title, description, category, student_hostel, assigned_hostel) VALUES ($1,'Door','Door lock broken','Carpentry','Vishwakarma','Vishwakarma') RETURNING id", [a]);
const cidC = r.rows?.[0]?.id;
await as(a, "INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('complaint-files', $1, $2, $3)", [`${cidC}/1-door.png`, a, a]);
await as(a, "INSERT INTO public.complaint_files (complaint_id, file_name, file_path, file_size, file_type) VALUES ($1,'door.png',$2,10,'image/png')", [cidC, `${cidC}/1-door.png`]);
await as(a, "INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('complaint-files', $1, $2, $3)", [`${cidC}/2-unrecorded.png`, a, a]);
r = await as(op, "SELECT name FROM storage.objects WHERE bucket_id = 'complaint-files' AND name LIKE $1", [`${cidC}/%`]);
check("operator sees every file in the complaint's folder, even unrecorded ones", r.rows?.length === 2, r.error || JSON.stringify(r.rows));
for (const [who, uid] of [["owner", a], ["warden", au], ["other student", b]]) {
  r = await as(uid, "DELETE FROM storage.objects WHERE name LIKE $1", [`${cidC}/%`]);
  check(`${who} cannot delete attachments`, !!r.error || r.affected === 0, r.error);
}
r = await as(op, "DELETE FROM storage.objects WHERE bucket_id = 'complaint-files' AND name LIKE $1", [`${cidC}/%`]);
check("operator can delete the complaint's files", r.affected === 2, r.error);
r = await as(op, "DELETE FROM public.complaints WHERE id = $1", [cidC]);
const leftRows = (await db.query("SELECT count(*)::int AS n FROM public.complaint_files WHERE complaint_id = $1", [cidC])).rows[0].n;
check("deleting the complaint removes its file records", r.affected === 1 && leftRows === 0, r.error);

// --- Warden assignment (operator only)
r = await as(a, "SELECT public.set_warden('f20240002@pilani.bits-pilani.ac.in', 'Budh')");
check("student cannot assign a warden", /admin/.test(r.error ?? ""), r.error);
r = await as(op, "SELECT public.set_warden('f20240002@pilani.bits-pilani.ac.in', 'Nowhere')");
check("unknown hostel is refused", /hostel/.test(r.error ?? ""), r.error);
r = await as(op, "SELECT public.set_warden('nobody@pilani.bits-pilani.ac.in', 'Budh')");
check("account that has not signed up is refused", /sign up/.test(r.error ?? ""), r.error);
r = await as(op, "SELECT public.set_warden('aarceus048@gmail.com', 'Budh')");
check("operator account cannot be turned into a warden", /admin/.test(r.error ?? ""), r.error);
r = await as(op, "SELECT public.set_warden('F20240002@pilani.bits-pilani.ac.in', 'Budh')");
let w = (await db.query("SELECT role, authority_role, authority_hostel FROM public.profiles WHERE id=$1", [b])).rows[0];
check("operator can make a student the Budh warden", !r.error && w.role === "authority" && w.authority_hostel === "Budh" && w.authority_role === "Warden", r.error || JSON.stringify(w));
r = await as(op, "SELECT public.remove_warden('f20240002@pilani.bits-pilani.ac.in')");
w = (await db.query("SELECT role, authority_role, authority_hostel FROM public.profiles WHERE id=$1", [b])).rows[0];
check("operator can remove a warden", !r.error && w.role === "student" && w.authority_hostel === null, r.error || JSON.stringify(w));
r = await as(a, "SELECT public.remove_warden('f20251225@pilani.bits-pilani.ac.in')");
check("student cannot remove a warden", /admin/.test(r.error ?? ""), r.error);
r = await as(op, "SELECT * FROM public.list_wardens()");
check("operator can list wardens", !r.error && r.rows.some(x => x.authority_hostel === "Vishwakarma"), r.error || JSON.stringify(r.rows));
r = await as(a, "SELECT * FROM public.list_wardens()");
check("student cannot list wardens", /admin/.test(r.error ?? ""), r.error);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
