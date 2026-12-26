import { Link } from 'react-router-dom';
import { NeedleIcon } from './icons';

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="Tailor — на главную">
      <span className="brand__mark">
        <NeedleIcon width={22} height={22} />
      </span>
      <span className="brand__text">
        <span className="brand__name">Tailor</span>
        <span className="brand__tagline">лекала по фото</span>
      </span>
    </Link>
  );
}
