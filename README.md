# Customer Success Hub

A multi-site Customer Success dashboard: a cross-site deadline view, a full
action tracker per project, and a Gantt chart per project. Built as a plain
static site (no build step) so it can be hosted directly on GitHub Pages,
backed by Firebase Authentication + Realtime Database.

## 1. One-time Firebase console setup

Your project (`customer-success-61021`) already exists and the app is wired
to its config. Three things need to be turned on in the [Firebase console](https://console.firebase.google.com/project/customer-success-61021):

1. **Enable Email/Password sign-in**
   Authentication → Sign-in method → enable the **Email/Password** provider.

2. **Publish the security rules**
   Realtime Database → Rules tab → paste in the contents of
   `database.rules.json` from this folder → Publish.
   These rules are what actually enforce the permission model (admins can
   edit everything; a site user can only edit their own site, and only
   their own site's projects/actions/milestones). The app's UI also hides
   controls a user shouldn't see, but the rules are the real gate.

3. **Add your GitHub Pages domain to Authorized domains**
   Authentication → Settings → Authorized domains → add
   `<your-github-username>.github.io` (or your custom domain, if you use one).
   `localhost` is already authorized by default, which is what lets you test
   locally before it's live.

## 2. Deploying to GitHub Pages

1. Push this folder to a GitHub repo.
2. Repo Settings → Pages → Source: deploy from the branch/folder containing
   `index.html` (root of `main`, or a `/docs` folder — whichever you prefer).
3. Visit the generated `https://<username>.github.io/<repo>/` URL.

Everything is plain HTML/CSS/JS with ES module imports straight from the
Firebase CDN — there's nothing to `npm install` or build.

## 3. First-time admin setup

The very first time the site loads, nobody exists in the system yet. On the
login screen, click **"First time setting this up? Create the admin
account"** and create your own account there — it becomes the first admin
automatically. The security rules only allow this self-provisioning path
while the `users` table is completely empty, so it can only happen once;
after that, click it again and you'll just be told an admin already exists.

From then on, **you (the admin) create every other login** from the **Users**
page — there's no public sign-up. When you add a user there, you set a
temporary password for them; tell them to sign in and you can add a
"change your password" step later if you want one (not included yet, since
you didn't ask for it — flag it if you'd like it added).

## 4. How the permission model works

- **Admins** (you'll be the first) can see and edit every site, project,
  action, and milestone, and are the only ones who can add new sites or
  create/manage user logins.
- **Site users** are tied to exactly one site (set when you create their
  account). They can **view** every site's data on the dashboard, but can
  only **edit** sites, projects, actions, and milestones that belong to
  their own assigned site.
- Project deletion is restricted to admins only (it cascades and removes
  every action, note, and milestone underneath it, so it's locked down a
  bit tighter than ordinary edits). Let me know if you'd rather site users
  be able to delete their own projects too — it's a one-line rule change.

## 5. A note on how user accounts are created

Firebase's client SDK has no "create a login for someone else" call that
doesn't also sign the *creator* out and into the new account — that
normally requires a server-side Admin SDK (Cloud Functions), which a plain
GitHub Pages site doesn't have. This app works around that with the
standard client-only trick: when you add a user, it spins up a second,
throwaway Firebase connection just to create that one login, then throws
it away — your own admin session is never touched.

One side effect: removing a user from the **Users** page deletes their
profile record (so they lose all access in the app), but it does **not**
delete their underlying Firebase Auth login. If you want that login gone
entirely, remove it manually in the console under Authentication → Users.
That one step does need the console since it's the one piece of user
management the client SDK genuinely can't do on its own.

## 6. File layout

```
index.html                  Login screen + app shell
css/styles.css               Design system (glass panels, sidebar, tables, Gantt theme)
js/firebase-config.js        Firebase init + the secondary-app user-creation helper
js/state.js                  Central live store (sites/projects/users), fed by Realtime DB listeners
js/auth.js                   Sign-in, sign-out, bootstrap-first-admin, admin-create-user
js/main.js                   Sidebar, routing, login-form wiring
js/dashboard-view.js         Cross-site KPI tiles + "nearing a deadline" table
js/sites-view.js             Admin: add/edit sites
js/users-view.js             Admin: add/edit/remove users
js/projects-view.js          Project list + "new project" modal
js/project-detail-view.js    Project tabs: Overview, Action Tracker, Gantt
js/gantt-view.js             Per-project Gantt chart (Frappe Gantt) + milestone editor
js/modal.js                  Small shared modal helper
js/utils.js                  Formatting/escaping helpers
database.rules.json          Realtime Database security rules — publish these in the console
```

## 7. Adding more sites later

Any admin can add a new site at any time from the **Sites** page — just the
Primary Customer Name, City, State, and full address, as requested. New
sites immediately become selectable when creating a project or a user.
