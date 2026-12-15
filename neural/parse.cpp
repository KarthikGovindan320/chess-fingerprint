#include <bits/stdc++.h>
using namespace std;
// Encode SAN using piece, destination and capture. Reserve 0 for padding.
int token(string s){
 if(s.rfind("O-O",0)==0)return s.rfind("O-O-O",0)==0?770:769;
 auto i=s.find_last_of("12345678");
 if(i==string::npos||!i||s[i-1]<'a'||s[i-1]>'h')return 0;
 int piece=string("NBRQK").find(s[0])+1;
 return 1+piece*64+(s[i]-'1')*8+s[i-1]-'a'+384*(s.find('x')!=string::npos);
}
int main(int argc,char** argv){
 ios::sync_with_stdio(false);cin.tie(nullptr);
 string s,w,b;
 unordered_map<string,int> ids;
 vector<string> names;
 auto id=[&](string a){if(!ids.count(a)){ids[a]=names.size();names.push_back(a);}return ids[a];};
 ofstream out(string(argv[1])+".bin",ios::binary);
 while(getline(cin,s)){
  if(s.rfind("[White \"",0)==0)w=s.substr(8,s.find('"',8)-8);
  if(s.rfind("[Black \"",0)==0)b=s.substr(8,s.find('"',8)-8);
  if(s.rfind("1. ",0)!=0)continue;
  uint16_t x[96]={}; int n=0;
  bool comment=false;
  for(size_t i=0,j;i<s.size()&&n<96;i=j+1){
   j=s.find(' ',i);if(j==string::npos)j=s.size();
   if(s[i]=='{')comment=true;
   if(comment){if(s[j-1]=='}')comment=false;continue;}
   if(i==j||isdigit(s[i])||s[i]=='*')continue;
   int v=token(s.substr(i,j-i));if(!v){n=0;break;}x[n++]=v;
  }
  if(n<32||w.empty()||b.empty())continue;
  int labels[]={id(w),id(b)};
  out.write((char*)labels,8);out.write((char*)x,sizeof(x));
 }
 ofstream f(string(argv[1])+".names");
 for(auto &a:names)f<<a<<"\n";
}
