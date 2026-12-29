"""python build.py <warrior|mage|healer|ranger|warden> preview|final <out>"""
import sys, importlib, time
n, mode, out = sys.argv[1:4]; t = time.time(); c = importlib.import_module(n).build(); c.ready()
if mode == "preview": c.preview(out)
else:
    from export import finish; finish(c, out)
print(round(time.time()-t, 1), "s")
