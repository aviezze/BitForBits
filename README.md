# BitForBits – Campus Connect

BITS Pilani students use BitForBits to raise hostel complaints and follow campus events. An AI model sorts each complaint by department and sends it to that hostel's authority, and the student can follow it until it's resolved.

**Live site:** https://bitforbits.vercel.app

Built as a team project at a hackathon.

## Features

- Sign-up is limited to `@pilani.bits-pilani.ac.in` emails. The database checks this as well as the form, and new accounts have to confirm their email.
- "Forgot password?" emails a link to set a new password.
- Students pick their hostel and a category, describe the problem and can attach photos or PDFs, which the warden opens from their dashboard. Authorities don't see who filed a complaint.
- Gemini reads each complaint, picks the department that should handle it (electrical, plumbing, Wi-Fi and so on), writes a short summary for the authority and gives a confidence score. If the review fails, for example because Gemini is busy, the student can run it again from their dashboard.
- Offensive language is blocked in the form and again by the database.
- Each complaint moves from Pending to In Progress to Resolved. The authority adds a comment with each change, and the student sees every comment on their dashboard.
- Students, authorities and operators each get their own dashboard.
- Operators choose the warden for each hostel, post campus events, and can delete complaints along with their attachments. Students see upcoming events in one place.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions) |
| AI | Gemini, called from a Supabase Edge Function |

## How it works

1. A student signs in with their BITS email and submits a complaint.
2. The complaint is saved in Postgres and appears on the dashboard of that hostel's authority.
3. The `analyze-complaint` edge function checks that the caller filed the complaint, asks Gemini for a structured classification, and saves it on the complaint.
4. The authority updates its status with a comment, and the student sees each update on their dashboard.

## Project structure

```
src/
  pages/          Landing, Auth, ResetPassword, NewComplaint,
                  AuthorityDashboard, OperatorDashboard, Events,
                  AddEvent, Settings
  components/     Navbar, AIReviewCard, attachments and updates,
                  shared UI components
  hooks/          sign-in state, complaint attachments and updates
  lib/            constants, email validation, profanity filter
  integrations/   Supabase client and generated types
supabase/
  migrations/     tables, access rules and database functions
  functions/      analyze-complaint (AI classification) and its test
  tests/          checks every access rule on a local Postgres
```

## Security

- Row Level Security is on for every table. Students see only their own complaints, authorities see only their hostel's, and operators see everything.
- Users can change their name and hostel, but never their own role. Only the operator can make someone a warden.
- Addresses with a `+` tag (`f2025xxxx+1@...`) can't sign up, because they reach the same inbox and would let one student make several accounts. Changing an account's email follows the same rules.
- Only people who can see a complaint can open its attachments. The server accepts files up to 5 MB, and only JPG, PNG, WebP or PDF.
- When filing a complaint, students fill in only the title, description, category and their own hostel. The status always starts as Pending, and only the AI function can write AI results. It classifies each complaint once, even if two requests arrive at the same moment.
- Wardens and operators can change a complaint's status, but not what the student wrote. The status and its comment are saved together, so a failed save never leaves half an update.
- Deleting a complaint deletes its attachments from storage too.
- Each student can file up to 10 complaints a day, with up to 5 attachments each. The limits hold even when many requests arrive at the same moment.
- The AI function treats complaint text as data, not instructions, and checks Gemini's reply before saving it. A complaint written to trick the model can only change that complaint's own AI fields, within the allowed values.
- New passwords need at least 8 characters.
- Helper functions that the access rules use sit outside the API, so nobody can call them directly.
- Response headers stop other sites from embedding the app in a frame, and a Content-Security-Policy lets the page run only its own scripts and talk only to its own Supabase project.

## Setting up your own copy

You need free accounts on [Supabase](https://supabase.com), [Google AI Studio](https://aistudio.google.com) (for a Gemini API key) and, to host it, [Vercel](https://vercel.com).

1. Create a Supabase project. From this folder, set up the database and the AI function:
   ```
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   npx supabase functions deploy analyze-complaint
   npx supabase secrets set GEMINI_API_KEY=<your-gemini-key>
   ```
   The function uses `gemini-3.8-flash` and switches to `gemini-3.5-flash-lite` when that model is busy. To try another model first, also set `GEMINI_MODEL`.
2. In Supabase, open **Authentication → URL Configuration**. Set the Site URL to your site's address and add `<your-site>/reset-password` to the Redirect URLs. For testing, you can turn off **Confirm email** under **Authentication → Sign In / Providers → Email**, but leave it on for a live site. In the same Email settings, set **Minimum password length** to 8 to match the app.
3. Copy `.env.example` to `.env` and fill in your project URL and publishable key from **Project Settings → API Keys**.
4. Run it:
   ```
   npm install
   npm run dev            # local site
   npm test               # page and unit tests
   npm run test:db        # access rules, on Postgres running in Node
   npm run test:function  # the AI function, with Gemini and Supabase faked
   ```
5. To host it, import the repo on Vercel and add the three `VITE_` variables from `.env`. `vercel.json` makes page links like `/reset-password` work. It also sets the Content-Security-Policy, which names this project's Supabase address, so replace `bdysninjxkicpydkvvmc.supabase.co` there with yours.

**Roles:** everyone who signs up is a student. To make someone the operator (admin):

1. A BITS address can sign up normally. For any other address, first allow it in the Supabase SQL editor (in lowercase), then create the account under **Authentication → Users → Add user**:
   ```sql
   insert into private.allowed_emails values ('their-address@example.com');
   ```
2. Once they've signed in, make them the operator:
   ```sql
   update public.profiles set role = 'operator' where email = 'their-address@example.com';
   ```

The operator makes other people wardens from the Wardens tab on their dashboard, once those people have signed up.

## Team

- Samanyu Khare
- Ayush Goyal
- Sai Bhavya Chinatalapudi
- Aviral Shukla
- Avyukta Sharma

## Future plans

- Hostel-specific announcements (mess timings, hostel nights, maintenance alerts)
- Laundry and maintenance schedules updated directly by the teams responsible
- Quick links to important contacts (warden, security, medical)
- Post-event feedback and ratings, and club pages
- Lost and found with hostel and location tags
