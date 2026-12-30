import 'dotenv/config';
import { z } from 'zod';

/** An empty line in .env counts as "not set". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must start with postgresql://'),
    DATABASE_CA_FILE: optional(z.string()),
    FRONTEND_URL: z.url().default('http://localhost:5173'),
    API_URL: optional(z.url()),
    BETTER_AUTH_SECRET: z.string().min(32, 'must have at least 32 characters'),
    SUPABASE_URL: optional(z.url()),
    SUPABASE_SECRET_KEY: optional(z.string().min(20)),
    SMTP_HOST: z.preprocess((value) => value || undefined, z.string().default('smtp.gmail.com')),
    SMTP_PORT: z.preprocess((value) => value || undefined, z.coerce.number().int().default(465)),
    SMTP_USER: optional(z.email()),
    // Google shows an app password in groups of four letters; the spaces do not belong to it.
    SMTP_PASSWORD: optional(z.string().transform((value) => value.replace(/\s/g, ''))),
    GOOGLE_CLIENT_ID: optional(
      z.string().trim().endsWith('.apps.googleusercontent.com', 'is not a Google client ID'),
    ),
    GOOGLE_CLIENT_SECRET: optional(z.string().trim().min(10)),
    AI_SERVICE_URL: optional(z.url({ protocol: /^https?$/ })),
    AI_SERVICE_KEY: optional(z.string().min(32, 'must have at least 32 characters')),
    RESEND_API_KEY: optional(z.string().min(10)),
    EMAIL_FROM: optional(z.string().min(3)),
  })
  .refine((env) => Boolean(env.SUPABASE_URL) === Boolean(env.SUPABASE_SECRET_KEY), {
    path: ['SUPABASE_SECRET_KEY'],
    message: 'set it together with SUPABASE_URL',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.SUPABASE_SECRET_KEY, {
    path: ['SUPABASE_SECRET_KEY'],
    message: 'is required on a public server',
  })
  .refine((env) => Boolean(env.RESEND_API_KEY) === Boolean(env.EMAIL_FROM), {
    path: ['EMAIL_FROM'],
    message: 'set it together with RESEND_API_KEY',
  })
  .refine((env) => Boolean(env.SMTP_USER) === Boolean(env.SMTP_PASSWORD), {
    path: ['SMTP_PASSWORD'],
    message: 'set it together with SMTP_USER',
  })
  .refine((env) => Boolean(env.GOOGLE_CLIENT_ID) === Boolean(env.GOOGLE_CLIENT_SECRET), {
    path: ['GOOGLE_CLIENT_SECRET'],
    message: 'set it together with GOOGLE_CLIENT_ID',
  })
  .refine((env) => Boolean(env.AI_SERVICE_URL) === Boolean(env.AI_SERVICE_KEY), {
    path: ['AI_SERVICE_KEY'],
    message: 'set it together with AI_SERVICE_URL',
  })
  .transform((env) => ({ ...env, API_URL: env.API_URL ?? `http://localhost:${env.PORT}` }));

export type Env = z.infer<typeof schema>;

/** Reads the settings once at start-up. Names what is wrong, but never prints a value. */
export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
  throw new Error(`Check backend/.env (see .env.example):\n  ${problems.join('\n  ')}`);
}
