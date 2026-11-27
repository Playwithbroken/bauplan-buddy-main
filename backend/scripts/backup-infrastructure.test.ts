import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Offline structural regression checks, NOT AWS validation/IAM simulation/deployment.
const template = JSON.parse(readFileSync(resolve(__dirname, '../../infra/aws/backup-storage.cloudformation.json'), 'utf8'));
const bucket = template.Resources.BackupBucket.Properties;
const key = template.Resources.BackupStorageKey.Properties;
const bucketStatements = template.Resources.BackupBucketPolicy.Properties.PolicyDocument.Statement;
const keyStatements = key.KeyPolicy.Statement;
const statement = (statements: any[], sid: string) => {
  const found = statements.filter(item => item.Sid === sid);
  assert.equal(found.length, 1, `Expected one ${sid}`);
  return found[0];
};

test('storage is private, ACL-free, versioned and governance-protected', () => {
  assert.deepEqual(bucket.PublicAccessBlockConfiguration, { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true });
  assert.deepEqual(bucket.OwnershipControls, { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] });
  assert.equal(bucket.AccessControl, undefined);
  assert.equal(bucket.VersioningConfiguration.Status, 'Enabled');
  assert.equal(bucket.ObjectLockEnabled, true);
  assert.equal(bucket.ObjectLockConfiguration.Rule.DefaultRetention.Mode, 'GOVERNANCE');
  assert.deepEqual(bucket.ObjectLockConfiguration.Rule.DefaultRetention.Days, { Ref: 'RetentionDays' });
  assert.equal(template.Parameters.RetentionDays.Default, undefined);
  assert.equal(bucket.LifecycleConfiguration, undefined, 'No automatic deletion before retention policy approval');
});

test('storage key is rotating, retained and distinct from application-envelope key', () => {
  assert.equal(key.EnableKeyRotation, true);
  assert.equal(key.BypassPolicyLockoutSafetyCheck, false);
  assert.equal(key.KeySpec, 'SYMMETRIC_DEFAULT');
  assert.equal(key.KeyUsage, 'ENCRYPT_DECRYPT');
  const encryption = bucket.BucketEncryption.ServerSideEncryptionConfiguration[0];
  assert.equal(encryption.BucketKeyEnabled, false, 'Object ARN context is required by key policy');
  assert.deepEqual(encryption.ServerSideEncryptionByDefault, { SSEAlgorithm: 'aws:kms', KMSMasterKeyID: { 'Fn::GetAtt': ['BackupStorageKey', 'Arn'] } });
  for (const resource of Object.values(template.Resources) as any[]) {
    assert.equal(resource.DeletionPolicy, 'Retain');
    assert.equal(resource.UpdateReplacePolicy, 'Retain');
  }
  assert(key.Description.includes('not the BPCB'));
});

test('writer and recovery grants separate S3 operations and KMS use', () => {
  const writer = statement(bucketStatements, 'WriterPutArchives');
  assert.deepEqual(writer.Action, ['s3:PutObject']);
  assert.deepEqual(writer.Principal, { AWS: { Ref: 'BackupWriterRoleArn' } });
  assert.deepEqual(writer.Resource, { 'Fn::Sub': '${BackupBucket.Arn}/archives/*' });
  const recovery = statement(bucketStatements, 'RecoveryReadArchives');
  assert.deepEqual(recovery.Action, ['s3:GetObject', 's3:GetObjectVersion']);
  assert.deepEqual(recovery.Principal, { AWS: { Ref: 'RecoveryRoleArn' } });
  const list = statement(bucketStatements, 'RecoveryListArchives');
  assert.deepEqual(list.Condition.StringLike['s3:prefix'], ['archives/', 'archives/*']);
  assert.deepEqual(statement(keyStatements, 'WriterGenerateOnlyViaS3').Action, ['kms:GenerateDataKey']);
  assert.deepEqual(statement(keyStatements, 'RecoveryDecryptOnlyViaS3').Action, ['kms:Decrypt']);
  const adminActions = statement(keyStatements, 'KeyAdministration').Action;
  assert(!adminActions.includes('kms:Decrypt'));
  assert(!adminActions.includes('kms:GenerateDataKey'));
  assert(!adminActions.some((action: string) => action.includes('*')));
});

test('explicit denials prevent writer reads, recovery writes and operator deletion/bypass', () => {
  const read = statement(bucketStatements, 'DenyWriterRead');
  assert.equal(read.Effect, 'Deny');
  assert(read.Action.includes('s3:GetObjectVersion'));
  assert.deepEqual(read.Principal, { AWS: { Ref: 'BackupWriterRoleArn' } });
  const write = statement(bucketStatements, 'DenyRecoveryWrite');
  assert.equal(write.Effect, 'Deny');
  assert.deepEqual(write.Action, ['s3:PutObject']);
  const destructive = statement(bucketStatements, 'DenyOperatorDeletionAndRetentionChanges');
  assert.equal(destructive.Effect, 'Deny');
  for (const action of ['s3:DeleteObject', 's3:DeleteObjectVersion', 's3:BypassGovernanceRetention', 's3:PutObjectRetention', 's3:PutObjectLegalHold']) assert(destructive.Action.includes(action));
  assert.deepEqual(destructive.Principal.AWS, [{ Ref: 'BackupWriterRoleArn' }, { Ref: 'RecoveryRoleArn' }]);
});

test('operator roles cannot relax bucket protections or use other data prefixes', () => {
  const management = statement(bucketStatements, 'DenyOperatorBucketManagement');
  assert.equal(management.Effect, 'Deny');
  assert.deepEqual(management.Action, ['s3:PutBucket*', 's3:DeleteBucket*', 's3:PutEncryptionConfiguration']);
  assert.deepEqual(management.Resource, { 'Fn::GetAtt': ['BackupBucket', 'Arn'] });
  const outside = statement(bucketStatements, 'DenyOperatorDataOutsideArchivePrefix');
  assert.equal(outside.Effect, 'Deny');
  assert.deepEqual(outside.NotResource, { 'Fn::Sub': '${BackupBucket.Arn}/archives/*' });
  assert.deepEqual(outside.Action, ['s3:PutObject', 's3:GetObject', 's3:GetObjectVersion']);
  assert.deepEqual(statement(bucketStatements, 'DenyOperatorListingOutsideArchivePrefix').Condition.StringNotLike, { 's3:prefix': ['archives/', 'archives/*'] });
});

test('TLS, exact SSE-KMS key and default-retention-only uploads are enforced', () => {
  assert.deepEqual(statement(bucketStatements, 'DenyInsecureTransport').Condition.Bool, { 'aws:SecureTransport': 'false', 'aws:PrincipalIsAWSService': 'false' });
  assert.deepEqual(statement(bucketStatements, 'DenyWrongEncryption').Condition.StringNotEquals, { 's3:x-amz-server-side-encryption': 'aws:kms' });
  assert.deepEqual(statement(bucketStatements, 'DenyWrongStorageKey').Condition.StringNotEquals, { 's3:x-amz-server-side-encryption-aws-kms-key-id': { 'Fn::GetAtt': ['BackupStorageKey', 'Arn'] } });
  for (const [sid, conditionKey] of [
    ['DenyRetentionDateOverrideOnUpload', 's3:object-lock-retain-until-date'],
    ['DenyRetentionModeOverrideOnUpload', 's3:object-lock-mode'],
    ['DenyLegalHoldOverrideOnUpload', 's3:object-lock-legal-hold'],
  ]) {
    const deny = statement(bucketStatements, sid);
    assert.equal(deny.Effect, 'Deny');
    assert.deepEqual(deny.Condition.Null, { [conditionKey]: 'false' });
  }
});

test('tenant identities get no backup grants; key use is account, S3 and archive-context constrained', () => {
  const deny = statement(bucketStatements, 'DenyForeignDataPrincipals');
  assert.equal(deny.Effect, 'Deny');
  assert.deepEqual(deny.Condition.ArnNotEquals['aws:PrincipalArn'], [{ Ref: 'BackupWriterRoleArn' }, { Ref: 'RecoveryRoleArn' }]);
  assert(bucketStatements.filter((item: any) => item.Effect === 'Allow').every((item: any) => item.Principal !== '*'));
  for (const sid of ['WriterGenerateOnlyViaS3', 'RecoveryDecryptOnlyViaS3']) {
    const condition = statement(keyStatements, sid).Condition;
    assert.deepEqual(condition.StringEquals['kms:CallerAccount'], { Ref: 'AWS::AccountId' });
    assert.deepEqual(condition.StringEquals['kms:ViaService'], { 'Fn::Sub': 's3.${AWS::Region}.amazonaws.com' });
    assert.deepEqual(condition.StringLike['kms:EncryptionContext:aws:s3:arn'], { 'Fn::Sub': 'arn:${AWS::Partition}:s3:::${BackupBucketName}/archives/*' });
  }
});

test('all three operator roles must differ and no secret/default account is embedded', () => {
  const assertions = template.Rules.DistinctOperatorRoles.Assertions;
  assert.equal(assertions.length, 3);
  const pairs = assertions.map((item: any) => item.Assert['Fn::Not'][0]['Fn::Equals'].map((ref: any) => ref.Ref).sort().join(':')).sort();
  assert.deepEqual(pairs, ['BackupWriterRoleArn:KeyAdministratorRoleArn', 'BackupWriterRoleArn:RecoveryRoleArn', 'KeyAdministratorRoleArn:RecoveryRoleArn']);
  for (const parameter of Object.values(template.Parameters) as any[]) assert.equal(parameter.Default, undefined);
  assert.deepEqual(Object.keys(template.Outputs).sort(), ['ArchivePrefix', 'BackupBucketName', 'BackupStorageKeyArn']);
  assert(!JSON.stringify(template).includes('AKIA'));
});

test('CloudFormation resource references do not introduce a circular dependency', () => {
  const names = new Set(Object.keys(template.Resources));
  const references = (value: any, found = new Set<string>()) => {
    if (!value || typeof value !== 'object') return found;
    if (names.has(value.Ref)) found.add(value.Ref);
    if (Array.isArray(value['Fn::GetAtt']) && names.has(value['Fn::GetAtt'][0])) found.add(value['Fn::GetAtt'][0]);
    if (typeof value['Fn::Sub'] === 'string') {
      for (const match of value['Fn::Sub'].matchAll(/\$\{([A-Za-z0-9]+)(?:\.[^}]+)?\}/g)) if (names.has(match[1])) found.add(match[1]);
    }
    for (const child of Object.values(value)) references(child, found);
    return found;
  };
  const graph = new Map<string, Set<string>>(Object.entries(template.Resources).map(([name, resource]) => [name, references(resource)]));
  const visit = (name: string, visiting: Set<string>, done: Set<string>) => {
    assert(!visiting.has(name), `Circular resource reference: ${name}`);
    if (done.has(name)) return;
    visiting.add(name);
    for (const dependency of graph.get(name)!) visit(dependency, visiting, done);
    visiting.delete(name); done.add(name);
  };
  const done = new Set<string>();
  for (const name of names) visit(name, new Set(), done);
});
