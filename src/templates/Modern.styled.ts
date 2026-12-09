import styled from 'styled-components';
import { RESUME_CONTAINER_ID } from 'templates/TwoColumns.styled';

const MUTED = '#5f6368';
const RULE = '#e3e5e8';

export const Page = styled.div.attrs({ id: RESUME_CONTAINER_ID, 'data-cv-root': '' })`
  margin: 0 auto;
  box-sizing: border-box;
  width: ${({ theme }) => theme.A4PageWidth};
  min-height: ${({ theme }) => theme.A4PageHeight};
  padding: 34px 42px 30px;
  border-top: 6px solid ${({ theme }) => theme.primaryColor};
  background: #fff;
  color: ${({ theme }) => theme.textColor};
  font-size: 10.8px;
  line-height: 1.36;
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.25);

  h1, h2, h3, p, ul {
    margin: 0;
  }

  ul {
    padding-left: 14px;
  }

  li::marker {
    color: ${({ theme }) => theme.primaryColor};
  }

  @media print {
    box-shadow: none;
  }
`;

export const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 18px;

  img {
    flex: none;
    width: 72px;
    height: 72px;
    border-radius: 50%;
    object-fit: cover;
  }
`;

export const Identity = styled.div`
  flex: 1;

  h1 {
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.3px;
    line-height: 1.1;
    color: ${({ theme }) => theme.titleColor};
  }
`;

export const Title = styled.p`
  margin-top: 3px !important;
  font-size: 14px;
  font-weight: 500;
  color: ${({ theme }) => theme.primaryColor};
`;

export const ContactLine = styled.p`
  margin-top: 6px !important;
  font-size: 10.5px;
  color: ${MUTED};
`;

export const Introduction = styled.p`
  margin-top: 10px !important;
  font-size: 11.2px;
  line-height: 1.45;
`;

export const Section = styled.section`
  margin-top: 12px;

  h2 {
    margin-bottom: 6px;
    padding-bottom: 2px;
    border-bottom: 1px solid ${RULE};
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    color: ${({ theme }) => theme.primaryColor};
  }
`;

export const Item = styled.article`
  & + & {
    margin-top: 7px;
  }

  ul {
    margin-top: 3px;
  }

  li + li {
    margin-top: 1px;
  }
`;

export const ItemHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;

  h3 {
    font-size: 12px;
    font-weight: 700;
    color: ${({ theme }) => theme.titleColor};
  }
`;

export const Dates = styled.p`
  flex: none;
  font-size: 10.5px;
  font-weight: 500;
  color: ${MUTED};
`;

export const Meta = styled.p`
  font-size: 10.5px;
  color: ${MUTED};
`;

export const Description = styled.p`
  margin-top: 3px !important;
`;

export const Context = styled.p`
  margin-top: 3px !important;
  font-style: italic;
`;

export const SkillList = styled.ul`
  padding-left: 0 !important;
  list-style: none;

  li + li {
    margin-top: 2px;
  }

  strong {
    color: ${({ theme }) => theme.titleColor};
  }
`;

/** Short items (soft skills, languages, hobbies) on one wrapping line, separated by dots. */
export const InlineList = styled.ul`
  display: flex;
  flex-wrap: wrap;
  padding-left: 0 !important;
  list-style: none;

  li + li::before {
    content: '·';
    margin: 0 7px;
    color: ${({ theme }) => theme.primaryColor};
    font-weight: 700;
  }
`;
