#!/usr/bin/env python3
"""본문 글자 수 실측 (가이드 v3.1.5 §2 '본문 분량 산정').
대상: 작품 HTML의 장면(section.spread) 본문 .story p. 제외: 제목·쪽 번호·section.activity(발견 노트·부록)·제작 메모.
줄바꿈은 공백 하나로 정규화, 연속 공백은 하나로 처리, 공백 포함 계수. 사용: python3 -I tools/ep01-prep/count_chars.py books/<slug>.html
"""
import re, sys, unicodedata
from html.parser import HTMLParser

class P(HTMLParser):
    def __init__(s): super().__init__(); s.sec=[]; s.cur=None; s.depth=0; s.in_story=0; s.in_p=0; s.skip=0
    def handle_starttag(s,t,a):
        a=dict(a); cls=(a.get("class") or "").split()
        if t=="section" and s.cur is None:
            s.cur={"id":a.get("id"),"skip":"activity" in cls,"text":[]}
        elif t=="div" and "story" in cls and s.cur: s.in_story=1
        elif t=="p" and s.in_story: s.in_p=1; s.cur["text"].append("")
    def handle_endtag(s,t):
        if t=="p": s.in_p=0
        elif t=="section" and s.cur is not None: s.sec.append(s.cur); s.cur=None; s.in_story=0
    def handle_data(s,d):
        if s.in_p and s.cur: s.cur["text"][-1]+=d

p=P(); p.feed(open(sys.argv[1],encoding="utf8").read())
tot=0
for s in p.sec:
    if s["skip"]: continue
    t=" ".join(re.sub(r"\s+"," ",unicodedata.normalize("NFC",x)).strip() for x in s["text"]).strip()
    tot+=len(t); print(f'{s["id"]}: {len(t)}')
print("total",tot,"OK" if 1500<=tot<=2500 else "FAIL(1500~2500)", "권장 2000~2200" if not 2000<=tot<=2200 else "권장 범위")
sys.exit(0 if 1500<=tot<=2500 else 1)
