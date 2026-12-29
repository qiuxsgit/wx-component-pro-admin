import { expect, it } from 'vitest'

import { domainUnion, parseComponentDomains, parseDomains, validDomain, versionDiff } from './domainValues'

it('只在服务商登记时移除协议，业务域名仍拒绝 WSS、端口和具体路径', () => {
  expect(parseComponentDomains('business', 'https://Shop.cn/;shop.cn')).toEqual(['shop.cn'])
  expect(parseDomains('https://shop.cn')).toEqual(['https://shop.cn'])
  for (const value of ['wss://api.cn', 'https://api.cn:443/', 'https://api.cn/p', 'https://api.cn?x=1', 'https://api.cn#top']) {
    expect(validDomain('business', parseComponentDomains('business', value)[0])).toBe(false)
  }
})

it('按测试版顺序合并两版，保留全网独有项，未知不能推断为空', () => {
  const snapshot = { testing: ['api', 'video'], published: ['api', 'old'], invalid: null }
  expect(domainUnion(snapshot)).toEqual(['api', 'video', 'old'])
  expect(versionDiff(snapshot)).toEqual({ added: ['video'], removed: ['old'] })
  expect(versionDiff({ ...snapshot, published: null })).toBeNull()
})

it('分号和换行分隔，忽略大小写和空项，保留端口', () => {
  expect(parseDomains('Api.cn;\n api.cn；a.cn:443; a.cn')).toEqual(['api.cn', 'a.cn:443', 'a.cn'])
  expect(validDomain('server', 'a.cn:443')).toBe(true)
  expect(validDomain('business', 'a.cn:443')).toBe(false)
  for (const value of ['a.cn:0', 'a.cn:65536', 'a.cn/p', 'a.cn?x', '*.a.cn', 'https://a.cn', '127.0.0.1', '-a.cn']) {
    expect(validDomain('server', value)).toBe(false)
  }
})
