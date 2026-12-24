// Where to report a vulnerability (RFC 9116). It has to expire within a year, so every build renews it.
import type { APIRoute } from 'astro';
import { profile } from '../../data/site';

export const GET: APIRoute = ({ site }) => {
  const expires = new Date(Date.now() + 364 * 24 * 60 * 60 * 1000).toISOString();
  const lines = [
    `Contact: mailto:${profile.email}`,
    `Expires: ${expires}`,
    'Preferred-Languages: en, es',
    `Canonical: ${new URL('/.well-known/security.txt', site)}`,
  ];
  return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
