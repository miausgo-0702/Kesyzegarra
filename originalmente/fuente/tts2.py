import sys, ssl, json
_o = ssl.create_default_context
def cdc(*a, **k):
    k['cafile']="/root/.ccr/ca-bundle.crt"; k.pop('capath',None); k.pop('cadata',None); return _o(*a, **k)
ssl.create_default_context = cdc
import asyncio, edge_tts
voice,text,out,rate=sys.argv[1:5]
async def main():
    c=edge_tts.Communicate(text,voice,rate=rate,boundary="WordBoundary")
    words=[]
    with open(out,'wb') as f:
        async for ch in c.stream():
            if ch["type"]=="audio": f.write(ch["data"])
            elif ch["type"]=="WordBoundary": words.append((round(ch["offset"]/1e7,3),ch["text"]))
    json.dump(words,open(out+'.json','w'),ensure_ascii=False)
asyncio.run(main())
