import { describe, expect, it } from 'vitest';
import { parseKeep, splitWords, toFileUrl, transform } from './transform';

describe('text transform', () => {
  const keep = parseKeep('GitHub, API, Node.js');

  it('changes case and keeps protected terms', () => {
    expect(transform('title', 'how to use the github api with node js', keep)).toBe(
      'How To Use The GitHub API With Node Js',
    );
    expect(transform('upper', 'use github', keep)).toBe('USE GitHub');
    expect(transform('lower', 'Read The API Docs', keep)).toBe('read the API docs');
    expect(transform('title', 'node.js rocks', keep)).toBe('Node.js Rocks');
  });

  it('makes sentence case across sentences and lines', () => {
    expect(transform('sentence', 'HELLO there. how ARE you? fine!\nnew line')).toBe(
      'Hello there. How are you? Fine!\nNew line',
    );
  });

  it('inverts case', () => {
    expect(transform('invert', 'Hello World')).toBe('hELLO wORLD');
  });

  it('splits identifiers into words', () => {
    expect(splitWords('parseHTTPResponse_v2 data-set')).toEqual([
      'parse',
      'HTTP',
      'Response',
      'v2',
      'data',
      'set',
    ]);
    expect(splitWords('Ünïcode wörds')).toEqual(['Ünïcode', 'wörds']);
  });

  it('writes code styles per line', () => {
    const input = 'user profile id\nXMLHttpRequest';
    expect(transform('camel', input)).toBe('userProfileId\nxmlHttpRequest');
    expect(transform('pascal', input)).toBe('UserProfileId\nXmlHttpRequest');
    expect(transform('snake', input)).toBe('user_profile_id\nxml_http_request');
    expect(transform('kebab', input)).toBe('user-profile-id\nxml-http-request');
    expect(transform('constant', input)).toBe('USER_PROFILE_ID\nXML_HTTP_REQUEST');
  });

  it('converts slashes and file URLs', () => {
    expect(transform('toForward', 'C:\\Users\\terry')).toBe('C:/Users/terry');
    expect(transform('toBack', 'a/b/c')).toBe('a\\b\\c');
    expect(transform('doubleBack', 'a\\b')).toBe('a\\\\b');
    expect(toFileUrl('C:\\Users\\a b\\x.pdf')).toBe('file:///C:/Users/a%20b/x.pdf');
    expect(toFileUrl('/home/me/notes.md')).toBe('file:///home/me/notes.md');
  });
});
