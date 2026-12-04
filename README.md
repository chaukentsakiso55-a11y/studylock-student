# StudyLock Student

The StudyLock student app (`com.studylock.student`): focus sessions that block distracting apps and websites,
planner, AI tutor, quizzes, notes, progress, rewards, offline Term 3 library and dictionary, parent pairing,
AdMob ads (banner and after-quiz). Includes the Wear OS companion (`wear/`).

It is a hybrid app: the interface is `studylock-exact.html` (kept at the repo root and in
`app/src/main/assets/`; the two copies must stay identical, CI checks this) and native Kotlin adds blocking,
pairing, the always-on parent link, AI, ads and the offline library.

Related repositories: **StudyLock-Parent** (the parent app) and **StudyLock-Firebase** (rules and AI function).
See SETUP.md.

## Build
Push to GitHub and run the "StudyLock Student build" workflow; download the `StudyLock-Student` artifact
(`studylock-student.apk`). No API key is stored in this repo or in the APK.
