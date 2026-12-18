# WinterAid — The last 100 blankets

**Pitch** A winter relief board that keeps every blanket accounted for even when a shelter changes its request mid-trip.

[Public source code](https://github.com/klauser08/WinterAid)

## Draft writeup

Two volunteers see one pickup. A shelter revises its request after the winner leaves the hub. Who has the extra blankets? WinterAid makes that question answerable from a phone.

Our synthetic Varanasi scenario starts with a pledge of 100 blankets against requests for 110. The coordinator records physical receipt and publishes a ranked pickup. A conditional claim lets one volunteer reserve 70. Before pickup, reducing the target to 40 releases 30 to stock. After pickup, the same edit leaves those 30 with the driver until a new route is accepted or the hub confirms a return. Each shelter acknowledges its own delivery. The coordinator can trace every change and see Park’s remaining shortage of ten.

The main technical challenge was preserving custody under concurrent edits and lost responses. The open-source AWS SDK for JavaScript encodes our state, event and retry records in DynamoDB format. SQLite commits them locally. Our audit decodes those records with the SDK, matches each receipt and checks custody totals. AWS SAM validates the infrastructure template locally. No cloud deployment was made. The bounded ledger suits a small demonstration. Distances are approximate. ChatGPT assisted planning and Codex assisted implementation and testing. Original artwork uses system fonts. Dependency credits are in THIRD_PARTY.md.

## Human checklist

- [ ] Check the [schedule](https://www.wemakedevs.org/aws/winter) and [rules](https://www.wemakedevs.org/aws/winter/rules). Opening was December 17 at 08:00 IST. On December 18 at about 16:13 IST the live countdown read 2 days, 7 hours. Stop competition work before December 21 at 00:00 IST. Label later work separately as post-event. Freeze features by 18:00 on December 20 and aim to submit by 21:00 IST.
- [ ] Confirm each person registered, checked in, meets student requirements, verified enrollment and joined the correct roster before lock. Claim no interview eligibility.
- [ ] Demonstrate the local AWS SDK audit and SAM validation as allowed by the event brief. Make no cloud claims. Keep at least three hours for evidence, recording and submission.
- [ ] Review genuine Git history, secrets, notices, teammates and AI disclosures. Verify the repository is accessible while signed out.
- [ ] Upload the actual demo under three minutes to YouTube, public or unlisted. Check video and public repository links signed out.
- [ ] Sign in to the [submission form](https://www.wemakedevs.org/aws/winter/submit), include the links, short writeup and disclosure, submit once before cutoff and retain confirmation.
