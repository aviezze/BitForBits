# BitForBits – Campus Connect

A platform for BITS Pilani students to raise hostel complaints and follow campus events. Complaints are classified by AI and sent to the right authority, and students can track them until they're resolved.

**Live site:** https://bitforbits.vercel.app

Built as a team project at a hackathon.

## Features

- **Verified sign-in:** only `@pilani.bits-pilani.ac.in` emails can sign up, checked in the database as well as the form.
- **Password reset:** "Forgot password?" emails a link to set a new password.
- **Anonymous complaints:** students choose their hostel and category, describe the issue, and can attach photos or files. Authorities don't see who filed a complaint.
- **AI classification:** an AI model reads each complaint, picks the department that should handle it (electrical, plumbing, Wi-Fi and so on), writes a short summary for the authority, and gives a confidence score.
- **Content filter:** offensive language is blocked before a complaint is submitted.
- **Status tracking:** each complaint moves from Pending to In Progress to Resolved, with updates from the authority.
- **Role-based dashboards:** separate views for students, authorities and operators.
- **Event hub:** operators post campus events and students browse them in one place.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions) |
| AI | Gemini, called from a Supabase Edge Function |
| Built with | Lovable, an AI-assisted development platform, for fast prototyping during the hackathon |

## How it works

1. A student signs in with their BITS email and submits a complaint.
2. The complaint is saved in Postgres and appears on the dashboard of that hostel's authority.
3. The `analyze-complaint` edge function checks that the caller filed the complaint, asks Gemini for a structured classification, and saves it on the complaint.
4. The authority updates its status, and the student sees each update on their dashboard.

## Project structure

```
src/
  pages/          Landing, Auth, ResetPassword, NewComplaint,
                  AuthorityDashboard, OperatorDashboard, Events,
                  AddEvent, Settings
  components/     Navbar, AIReviewCard, shared UI components
  lib/            constants, email validation, profanity filter (with tests)
  integrations/   Supabase client and generated types
supabase/
  migrations/     tables: profiles, complaints, complaint_files,
                  complaint_updates, events
  functions/      analyze-complaint (AI classification)
```

## Security

- Row Level Security on every table: students see only their own complaints, authorities only their hostel's, operators everything.
- Users can change only their name, hostel and notification settings, never their own role.
- Complaint attachments can be read only by people who can see the complaint.
- The AI function only classifies a complaint for the student who filed it, and saves the result itself, so students can't write AI results.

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
2. In Supabase, open **Authentication → URL Configuration**. Set the Site URL to your site's address and add `<your-site>/reset-password` to the Redirect URLs. For testing, you can turn off **Confirm email** under **Authentication → Sign In / Providers → Email**.
3. Copy `.env.example` to `.env` and fill in your project URL and publishable key from **Project Settings → API Keys**.
4. Run it:
   ```
   npm install
   npm run dev     # local site
   npm test        # unit tests
   ```
5. To host it, import the repo on Vercel and add the three `VITE_` variables from `.env`. `vercel.json` makes page links like `/reset-password` work.

**Roles:** `aarceus048@gmail.com` signs up as the operator and `f20251225@pilani.bits-pilani.ac.in` as the Vishwakarma warden (see `handle_new_user` in the migrations). Everyone else is a student. To change someone's role, edit their row in the `profiles` table in the Supabase dashboard.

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
