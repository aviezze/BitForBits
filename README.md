# BitForBits – Campus Connect

A platform for BITS Pilani students to raise hostel complaints and follow campus events. Complaints are classified by AI and sent to the right authority, and students can track them until they're resolved.

**Live site:** https://bitforbits.lovable.app

Built as a team project at a hackathon.

## Features

- **Verified sign-in:** only `@pilani.bits-pilani.ac.in` emails can sign up.
- **Anonymous complaints:** students choose their hostel and category, describe the issue, and can attach photos or files.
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
2. The `analyze-complaint` edge function sends the complaint to the AI model, which returns a structured classification.
3. The complaint is saved in Postgres with that classification and appears on the matching authority's dashboard.
4. The authority updates its status, and the student sees each update on their dashboard.

## Project structure

```
src/
  pages/          Landing, Auth, NewComplaint, AuthorityDashboard,
                  OperatorDashboard, Events, AddEvent, Settings
  components/     Navbar, AIReviewCard, shared UI components
  lib/            constants, email validation, profanity filter
  integrations/   Supabase client and generated types
supabase/
  migrations/     tables: profiles, complaints, complaint_files,
                  complaint_updates, events
  functions/      analyze-complaint (AI classification)
```

## Running locally

```
git clone https://github.com/aviezze/BitForBits.git
cd BitForBits
npm install
cp .env.example .env    # then add your Supabase project values
npm run dev
```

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
