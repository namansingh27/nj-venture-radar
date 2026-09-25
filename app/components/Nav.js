'use client';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Ranked startups' },
  { href: '/scout', label: 'Scout' },
  { href: '/ecosystem', label: 'Ecosystem' },
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="main" aria-label="Main">
      {LINKS.map((l) => {
        const active = l.href === '/' ? path === '/' || path.startsWith('/startup') : path.startsWith(l.href);
        return (
          <a key={l.href} href={l.href} aria-current={active ? 'page' : undefined}>
            {l.label}
          </a>
        );
      })}
    </nav>
  );
}
