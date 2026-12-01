import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

import { MailModule } from '../../shared/mail/mail.module';
import { AuthorizationModule } from '../authorization/authorization.module';
import { FilesModule } from '../files/files.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { AccountDeletionService } from './account-deletion.service';
import { AccountDeletionTimer } from './account-deletion.timer';
import { AccountEventService } from './account-event.service';
import { AccountPhotoService } from './account-photo.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthTokenService } from './auth-token.service';
import { NewPasswordService } from './new-password.service';
import { OrganizationDeletionController } from './organization-deletion.controller';
import { OrganizationDeletionService } from './organization-deletion.service';
import { OrganizationDeletionTimer } from './organization-deletion.timer';
import { OrganizationStartController } from './organization-start.controller';
import { OrganizationStartService } from './organization-start.service';
import { PasswordService } from './password.service';
import { PasswordLeakService } from './password-leak.service';
import { SessionService } from './session.service';
import { SessionContextMiddleware } from './session-context.middleware';

@Module({
  // FilesModule for the storage a person's photo goes to (ADR-063).
  imports: [AuthorizationModule, FilesModule, MailModule, NotificationsModule],
  controllers: [
    AuthController,
    AccountController,
    OrganizationDeletionController,
    OrganizationStartController,
  ],
  providers: [
    AuthService,
    AuthTokenService,
    PasswordService,
    SessionService,
    SessionContextMiddleware,
    AccountService,
    AccountEventService,
    AccountPhotoService,
    AccountDeletionService,
    AccountDeletionTimer,
    // Deleting an organization (ADR-070) lives beside deleting an account:
    // they share the deletion day, the emails and the only member's account.
    OrganizationDeletionService,
    OrganizationDeletionTimer,
    // Starting one (ADR-078), an account's act before any organization.
    OrganizationStartService,
    // Whether a new password has appeared in a leak (ADR-096), and the
    // check every new password meets, which asks it.
    PasswordLeakService,
    NewPasswordService,
  ],
  // Exported for the guard, and for password-change flows that must revoke
  // other sessions (ADR-011). AuthTokenService is exported so admin-created
  // users can be issued a verification token from core/users; it,
  // AccountEventService and AuthService's verification email for accepting
  // an invitation (ADR-077); NewPasswordService for the invitations'
  // new passwords and the demo seed's colleagues (ADR-096).
  exports: [
    SessionService,
    PasswordService,
    AuthTokenService,
    AccountEventService,
    AuthService,
    NewPasswordService,
  ],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Every route, including public ones: a logged-in user hitting /v1/auth/login
    // should still have their old session available to rotate.
    consumer.apply(SessionContextMiddleware).forRoutes('*');
  }
}
