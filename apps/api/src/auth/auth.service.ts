import { ConflictException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { memberships, organizations, users } from '@riyamaga/database';
import { DatabaseService } from '../database/database.service';
import { RegisterDto } from './dto/register.dto';
import { PasswordService } from './password.service';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'org';
}

// Drizzle may wrap driver errors, so check both the error and its cause.
function uniqueViolationOn(err: unknown): string | null {
  const e = err as {
    code?: string;
    constraint_name?: string;
    cause?: { code?: string; constraint_name?: string };
  };
  if (e?.code === '23505') return e.constraint_name ?? '';
  if (e?.cause?.code === '23505') return e.cause.constraint_name ?? '';
  return null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: PasswordService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await this.passwords.hash(dto.password);
    const slug = `${slugify(dto.organizationName)}-${randomBytes(3).toString('hex')}`;

    try {
      return await this.database.db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({ name: dto.name, email: dto.email, passwordHash })
          .returning({ id: users.id, name: users.name, email: users.email });

        const [organization] = await tx
          .insert(organizations)
          .values({ name: dto.organizationName, slug })
          .returning({
            id: organizations.id,
            name: organizations.name,
            slug: organizations.slug,
          });

        await tx.insert(memberships).values({
          organizationId: organization.id,
          userId: user.id,
          role: 'owner',
          status: 'active',
        });

        return { user, organization };
      });
    } catch (err) {
      const constraint = uniqueViolationOn(err);
      if (constraint !== null && constraint.includes('email')) {
        throw new ConflictException('Email is already registered');
      }
      throw err;
    }
  }
}