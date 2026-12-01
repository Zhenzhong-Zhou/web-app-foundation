import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as ts from 'typescript';

/**
 * Every route that sets a new password calls the check every new password
 * meets, once, before it hashes (ADR-096, Consequences): read from the
 * code's own syntax, so a mention in a comment does not count, and a new
 * route cannot miss it.
 */
const SRC = join(__dirname, '..', '..');

type Check = 'check' | 'checkFor' | 'checkObvious';

const CHECKS: Check[] = ['check', 'checkFor', 'checkObvious'];

interface Setter {
  file: string;
  className: string;
  method: string;
  /**
   * `check` on the five routes, `checkFor` where the route holds only the
   * account's id; the obvious list alone for the demo seed's.
   */
  calls: Check;
}

/**
 * Each DTO field that takes a new password, held to PASSWORD_MIN_LENGTH by
 * IsLongEnoughPassword, and the methods that set the password it carries.
 */
const SETTERS: Record<string, Setter[]> = {
  'RegisterDto.password': [
    {
      file: 'core/auth/auth.service.ts',
      className: 'AuthService',
      method: 'register',
      calls: 'check',
    },
  ],
  'ResetPasswordDto.password': [
    {
      file: 'core/auth/auth.service.ts',
      className: 'AuthService',
      method: 'resetPassword',
      calls: 'checkFor',
    },
  ],
  'ChangePasswordDto.newPassword': [
    {
      file: 'core/auth/account.service.ts',
      className: 'AccountService',
      method: 'changePassword',
      calls: 'checkFor',
    },
  ],
  'AcceptInvitationDto.password': [
    {
      file: 'core/invitations/invitation-acceptance.service.ts',
      className: 'InvitationAcceptanceService',
      method: 'acceptNew',
      calls: 'check',
    },
    {
      file: 'core/invitations/organization-invitation-acceptance.service.ts',
      className: 'OrganizationInvitationAcceptanceService',
      method: 'acceptNew',
      calls: 'check',
    },
  ],
  // No route: the demo seed's colleagues alone, never the lookup.
  'CreateUserDto.password': [
    {
      file: 'core/users/users.service.ts',
      className: 'UsersService',
      method: 'create',
      calls: 'checkObvious',
    },
  ],
};

/**
 * The hashes of a password that sets none: the decoy hashed at boot, which
 * nobody holds, and sign-in's rehash of the password it was given.
 */
const NOT_SETTING = ['AuthService.onModuleInit', 'AuthService.login'];

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(join(SRC, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
}

/** Every node under one, depth first, in the order the source has them. */
function nodesOf(root: ts.Node): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    found.push(node);
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(root, visit);
  return found;
}

/** The server's own files, its specs aside. */
function sourceFiles(): string[] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
    .sort();
}

/** `Class.field` for each field IsLongEnoughPassword() decorates. */
function newPasswordFields(): string[] {
  return sourceFiles().flatMap((file) =>
    nodesOf(parse(file))
      .filter(ts.isPropertyDeclaration)
      .filter((field) =>
        (ts.getDecorators(field) ?? []).some(
          (decorator) =>
            ts.isCallExpression(decorator.expression) &&
            decorator.expression.expression.getText() ===
              'IsLongEnoughPassword',
        ),
      )
      .map((field) => {
        const owner = field.parent as ts.ClassDeclaration;
        return `${owner.name?.text}.${field.name.getText()}`;
      }),
  );
}

/** The calls in a node whose callee reads exactly so, in source order. */
function callsTo(root: ts.Node, callee: string): ts.CallExpression[] {
  return nodesOf(root)
    .filter(ts.isCallExpression)
    .filter((call) => call.expression.getText() === callee);
}

function methodOf(setter: Setter): ts.MethodDeclaration {
  const method = nodesOf(parse(setter.file))
    .filter(ts.isClassDeclaration)
    .find((each) => each.name?.text === setter.className)
    ?.members.filter(ts.isMethodDeclaration)
    .find((each) => each.name.getText() === setter.method);
  if (!method) throw new Error(`No ${setter.className}.${setter.method}`);
  return method;
}

describe('the routes that set a new password (ADR-096)', () => {
  const setters = Object.values(SETTERS).flat();

  it('knows each DTO field held to the least length', () => {
    expect(newPasswordFields().sort()).toEqual(Object.keys(SETTERS).sort());
  });

  it('calls the check once in each, before the hash', () => {
    const counted = setters.map((setter) => {
      const method = methodOf(setter);
      const checks = callsTo(method, `this.newPassword.${setter.calls}`);
      const other = CHECKS.filter((each) => each !== setter.calls).flatMap(
        (each) => callsTo(method, `this.newPassword.${each}`),
      );
      const [hash] = callsTo(method, 'this.passwords.hash');
      return [
        `${setter.className}.${setter.method}`,
        checks.length,
        other.length,
        checks.every((call) => hash && call.getStart() < hash.getStart()),
      ];
    });

    expect(counted).toEqual(
      setters.map((setter) => [
        `${setter.className}.${setter.method}`,
        1,
        0,
        true,
      ]),
    );
  });

  it('finds every hash of a password in one of them, or setting none', () => {
    const hashing = sourceFiles().flatMap((file) =>
      callsTo(parse(file), 'this.passwords.hash').map((call) => {
        let node: ts.Node = call;
        while (node.parent && !ts.isMethodDeclaration(node)) node = node.parent;
        if (!ts.isMethodDeclaration(node)) return file;
        const owner = node.parent as ts.ClassDeclaration;
        return `${owner.name?.text}.${node.name.getText()}`;
      }),
    );

    expect([...new Set(hashing)].sort()).toEqual(
      [
        ...setters.map((setter) => `${setter.className}.${setter.method}`),
        ...NOT_SETTING,
      ].sort(),
    );
  });
});
