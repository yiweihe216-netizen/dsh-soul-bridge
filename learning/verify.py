# Separate process grades only delivered outputs. No access to candidate object.
import json,sys
data=json.loads(sys.stdin.read())
gold=[[12,60,96,0],['blue','red','red','red'],[630,930,90,329]]
assert len(data)==2
for group,expected in zip(data,[[4,1,4],[1,1,0]]):
 assert len(group)==3 and all(len(row)==4 for row in group)
 scores=[sum(x==y for x,y in zip(row,key)) for row,key in zip(group,gold)]
 assert scores==expected
 print(scores,sum(scores))
print('Original all-three gate FAILED. Desk fell short of two wins. No threshold change.')
