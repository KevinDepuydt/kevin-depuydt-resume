import { NavLink, Outlet } from 'react-router-dom';
import { Bar, Content } from 'components/app-shell/AppShell.styled';

/** Top navigation bar wrapping every route except the print page. */
export default function AppShell() {
  return (
    <>
      <Bar>
        <NavLink to="/" end>CV</NavLink>
        <NavLink to="/library">Bibliothèque</NavLink>
        <NavLink to="/offers">Offres</NavLink>
        <NavLink to="/settings">Réglages</NavLink>
      </Bar>
      <Content>
        <Outlet />
      </Content>
    </>
  );
}
