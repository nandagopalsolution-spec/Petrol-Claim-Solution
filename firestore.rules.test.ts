import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Static and structural verification suite for the Dirty Dozen security invariants
 * declared in security_spec.md against firestore.rules.
 */
describe('Firestore Security Rules — Dirty Dozen Invariant Verification', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
  const activePath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
  const rules = fs.readFileSync(activePath, 'utf-8').replace(/\s+/g, ' ');

  it('1. Enforces default-deny global safety net', () => {
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('2. Blocks Identity Spoofing by matching ownerId/uid to request.auth.uid', () => {
    expect(rules).toContain('incoming().ownerId == request.auth.uid');
    expect(rules).toContain('existing().uid == request.auth.uid');
  });

  it('3. Prevents Role Self-Escalation on user profile creation and updates', () => {
    expect(rules).toContain("incoming().role == 'Employee'");
    expect(rules).toContain('incoming().canEditRate == false');
    expect(rules).toContain('incoming().role == existing().role');
  });

  it('4. Blocks Shadow Field Injection via keys().hasOnly() on all entities', () => {
    expect(rules).toContain('data.keys().hasAll(');
    expect(rules).toContain('data.keys().hasOnly(');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly(');
  });

  it('5. Enforces Master Gate get() on ClaimEntry subcollection checking parent status', () => {
    expect(rules).toContain('get(/databases/$(database)/documents/claimMonths/$(claimMonthId))');
    expect(rules).toContain("in ['Draft', 'Rejected']");
  });

  it('6. Prevents Workflow State Shortcutting with explicit transition gates', () => {
    expect(rules).toContain("existing().status in ['Draft', 'Rejected'] && incoming().status == 'Submitted'");
    expect(rules).toContain("existing().status == 'Submitted' && incoming().status in ['Checked', 'Rejected']");
    expect(rules).toContain("existing().status == 'Checked' && incoming().status in ['Approved', 'Rejected']");
    expect(rules).toContain("existing().status == 'Approved' && incoming().status in ['Issued', 'Rejected']");
  });

  it('7. Enforces Terminal State Locking for Issued claims', () => {
    expect(rules).toContain("existing().status != 'Issued'");
  });

  it('8. Enforces Path Variable Hardening (ID Poisoning Guard)', () => {
    expect(rules).toContain("function isValidId(id)");
    expect(rules).toContain("id.matches('^[a-zA-Z0-9_\\\\-]+$')");
  });

  it('9. Enforces String Size Limits matching firebase-blueprint.json', () => {
    expect(rules).toContain('.size() <= 500');
    expect(rules).toContain('.size() <= 160');
    expect(rules).toContain('.size() <= 120');
  });

  it('10. Enforces PII Isolation on /users/{userId}', () => {
    expect(rules).toContain('allow get: if isSignedIn() && isValidId(userId) && (isOwner(userId) || isAdmin());');
  });

  it('11. Prevents Email Spoofing by mandating email_verified == true', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
  });

  it('12. Makes Audit Logs strictly append-only (no update or delete)', () => {
    expect(rules).toContain('allow update, delete: if false;');
  });

  it('13. Isolates /notifications to recipientUid and restricts user updates to read flag only', () => {
    expect(rules).toContain('match /notifications/{notificationId}');
    expect(rules).toContain('existing().recipientUid == request.auth.uid');
    expect(rules).toContain("incoming().diff(existing()).affectedKeys().hasOnly(['read'])");
  });

  it('14. Bounds optional monthlyTargetLimit on /users/{userId} without weakening RBAC locks', () => {
    expect(rules).toContain('data.monthlyTargetLimit <= 10000000');
    expect(rules).toContain("'monthlyTargetLimit'");
    expect(rules).toContain('incoming().role == existing().role');
  });
});

