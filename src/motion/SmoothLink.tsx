import type { MouseEvent } from 'react';
import { Link, NavLink, type LinkProps, type NavLinkProps } from 'react-router-dom';
import { useSmoothNavigate } from './motion';

/** ลิงก์จริงเสมอ เปิดแท็บใหม่ด้วย Ctrl หรือปุ่มกลางได้ตามปกติ */
function useSmoothClick(to: string, onClick?: (event: MouseEvent<HTMLAnchorElement>) => void) {
  const go = useSmoothNavigate();
  return (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(to);
  };
}

export function SmoothLink({ to, onClick, ...props }: Omit<LinkProps, 'to'> & { to: string }) {
  return <Link {...props} to={to} onClick={useSmoothClick(to, onClick)} />;
}

export function SmoothNavLink({ to, onClick, ...props }: Omit<NavLinkProps, 'to'> & { to: string }) {
  return <NavLink {...props} to={to} onClick={useSmoothClick(to, onClick)} />;
}
