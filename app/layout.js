import './globals.css';
import Nav from './components/Nav';

export const metadata = {
  title: 'NJ Venture Radar',
  description: 'Find New Jersey startups early, scored against 1435 Capital’s thesis.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap"
        />
      </head>
      <body>
        <header className="topbar">
          <div className="shell">
            <a href="/" className="brand" aria-label="NJ Venture Radar home">
              <span className="gauge" aria-hidden="true" />
              NJ Venture Radar
            </a>
            <Nav />
          </div>
        </header>
        <main className="shell">{children}</main>
        <footer>
          <div className="shell">
            Built for 1435 Capital from public data: SBIR.gov, USPTO PatentsView, public job boards and cited web sources.
            A research tool, not investment advice.
          </div>
        </footer>
      </body>
    </html>
  );
}
