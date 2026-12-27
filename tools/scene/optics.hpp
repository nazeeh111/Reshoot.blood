// Small orthographic ray tracer for the synthetic camera. All scene units
// are millimetres. No graphics API or external scene assets required.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>
using namespace std;
struct V {
    double x=0,y=0,z=0;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(double s)const{return {x*s,y*s,z*s};}
    V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
    double at(int i)const{return i==0?x:i==1?y:z;}
};
const V white={1,1,1};
double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
double len(V a){return sqrt(dot(a,a));}
V norm(V a){return a*(1.0/max(len(a),1e-12));}
V lower(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V upper(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
double sat(double f){return min(1.,max(0.,f));}
struct RNG{
    uint32_t s;
    double next(){s^=s<<13;s^=s>>17;s^=s<<5;return s/4294967296.;}
    double sym(){return next()*2-1;}
};
struct Surface { V diffuse; double reflection, roughness; int pattern=0; };
struct Ray {
    V o,d,inv;
    Ray(V p,V w):o(p),d(w),inv{1/(w.x+1e-23),1/(w.y+1e-23),1/(w.z+1e-23)}{}
    V point(double t)const{return o+d*t;}
};
struct Hit {double t=1e10; int id=-1;};
struct Solid { V c,e; int shape; double bevel; Surface mat; };
vector<Solid> solids;
void block(V c,V size,Surface mat,double bevel=.5){solids.push_back({c,size*.5,0,bevel,mat});}
void disk(V c,double r,double h,Surface mat,double bevel=.25){solids.push_back({c,{r,r,h*.5},1,bevel,mat});}
void orb(V c,double r,Surface mat){solids.push_back({c,{r,r,r},2,0,mat});}
struct Node{V lo,hi;int l=-1,r=-1,begin,end;};
vector<Node> nodes;
int tree(int a,int b) {
    V lo=white*1e8,hi=white*-1e8;
    for(int i=a;i<b;i++){auto &s=solids[i];lo=lower(lo,s.c-s.e);hi=upper(hi,s.c+s.e);}
    int here=(int)nodes.size();nodes.push_back({lo,hi,-1,-1,a,b});
    if(b-a>4){
        V w=hi-lo;int axis=w.z>max(w.x,w.y)?2:(w.x>w.y?0:1);
        int m=(a+b)/2;
        nth_element(solids.begin()+a,solids.begin()+m,solids.begin()+b,
            [axis](const Solid&a,const Solid&b){return a.c.at(axis)<b.c.at(axis);});
        int l=tree(a,m),r=tree(m,b);
        nodes[here].l=l;nodes[here].r=r;
    }
    return here;
}

double slab(V a,V b,const Ray&r,double maxT){
    V u=(a-r.o)*r.inv,v=(b-r.o)*r.inv;
    V lo=lower(u,v),hi=upper(u,v);
    double start=max(lo.x,max(lo.y,lo.z)),end=min(hi.x,min(hi.y,hi.z));
    return (end>0 && start<=end && start<maxT)?start:1e10;
}
double intersect(const Solid&s,const Ray&r,double k){
    if(s.shape==0)return slab(s.c-s.e,s.c+s.e,r,k);
    V o=r.o-s.c;
    if(s.shape==2){
        double q=dot(o,r.d),h=q*q-dot(o,o)+s.e.x*s.e.x;
        return h<0?1e10:-q-sqrt(h);
    }
    double a=r.d.x*r.d.x+r.d.y*r.d.y;
    double b=o.x*r.d.x+o.y*r.d.y;
    double c=o.x*o.x+o.y*o.y-s.e.x*s.e.x;
    double h=b*b-a*c;
    if(h<0)return 1e10;
    double z1=(-s.e.z-o.z)*r.inv.z, z2=(s.e.z-o.z)*r.inv.z;
    double t0=min(z1,z2), t1=max(z1,z2);
    if(a>1e-12){
        double q=sqrt(h);
        t0=max(t0,(-b-q)/a);t1=min(t1,(-b+q)/a);
    }else if(c>0)return 1e10;
    return t1>=t0?t0:1e10;
}
void trace(int i,const Ray&r,Hit& h,bool any=false) {
    const auto& n=nodes[i];
    if(slab(n.lo,n.hi,r,h.t)>=h.t)return;
    if(n.l<0){
        for(int j=n.begin;j<n.end;j++){
            double t=intersect(solids[j],r,h.t);
            if(t>.0005 && t<h.t){h={t,j};if(any)return;}
        }
    }else{
        trace(n.l,r,h,any);
        if(!any||h.id<0)trace(n.r,r,h,any);
    }
}
V normal(const Solid&s,V p){
    V q=p-s.c;
    if(s.shape==2)return norm(q);
    double w=max(.001,min(s.bevel,min(s.e.z,min(s.e.x,s.e.y))));
    V e=s.e-white*w;
    V core=upper(lower(e,q),e*-1);
    if(s.shape==1){
        double r=sqrt(q.x*q.x+q.y*q.y);
        double f=min(1.,e.x/max(r,.0001));
        core.x=q.x*f;core.y=q.y*f;
    }
    return norm(q-core);
}

double shiftX = 0;
V studio(V p,V d) {
    p.x+=shiftX;
    if(d.z<0) return V{.12,.14,.16}*(1.+d.z*.4);
    double x=p.x+(460.-p.z)*d.x/d.z,y=p.y+(460.-p.z)*d.y/d.z;
    if(x>-490&&x<115&&y>-380&&y<580)return {3.5,3.65,4.1};
    if(x>138&&x<380&&y<-280&&y>-510)return {2.8,3.,3.5};
    if(x>530&&x<640&&y>-580&&y<200)return {3.5,3.3,3.0};
    if(y>670&&y<1100&&x<500)return {1.1,1.25,1.45};
    if(d.z<.21 && d.y>-.7)return {.86,.9,.96};
    return {.028,.034,.044};
}

bool clear(V p,V l) {
    Hit h{len(l-p),-1};
    trace(0,Ray(p,norm(l-p)),h,true);
    return h.id<0;
}
V light(RNG &rng,int index) {
    if(index==0)return {-10-shiftX+rng.sym()*122,-140+rng.sym()*97,368};
    if(index==1)return {471-shiftX+rng.sym()*68,102+rng.sym()*110,309};
    return {202-shiftX+175*rng.sym(),-258+20*rng.sym(),304};
}
double weight(int k){return k==0?.65:(k==1?.24:.11);}
vector<unsigned char> stencils;
V pigment(const Surface&m,V p){
    if(m.pattern==0)return m.diffuse;
    if(m.pattern==1){
        int x=int((p.x+2)*8),y=int((p.y+106)*8);
        double ink=(x>=0&&x<3712&&y>=0&&y<1696)?stencils[y*3712+x]/255.:0;
        double t=sin(p.x*7.8+sin(p.y*9.4))*cos(p.y*27.18);
        double v=.94+.026*t+.015*cos(76.6*p.y)+.038*cos(31.81*p.y+p.x*.044);
        return m.diffuse*(v*(1-ink)) + V{.79,.8,.82}*ink;
    }
    if(m.pattern==2)return m.diffuse*(.87+.13*sin(p.y*39+p.z*15));
    return m.diffuse*(.84+.12*cos(p.x*10)+.04*cos(p.y*7.1));
}
V shade(const Ray&r,const Hit&h,RNG&rng,int depth=0) {
    const auto&s=solids[h.id];auto&m=s.mat;
    V p=r.point(h.t),n=normal(s,p),kd=pigment(m,p),q=p+n*.01;
    V lit={.17,.19,.22};
    for(int k=0;k<3;k++){
        V l=light(rng,k),u=l-p;
        double strength=max(0.,dot(n,norm(u)))*weight(k)*1.7*(185000./(70000+dot(u,u)));
        if(strength>.0001&&clear(q,l))lit=lit+(k==1?V{1.,.94,.9}:V{.95,.98,1.04})*strength;
    }
    V diff=kd*lit;
    if(m.reflection<=0)return diff;
    double nv=sat(-dot(r.d,n));
    V scatter={rng.sym(),rng.sym(),rng.sym()};
    V w=norm(r.d+n*(2*nv)+scatter*m.roughness);
    V gloss=studio(p,w);
    if(m.pattern==1)gloss=V{.21,.25,.31};
    if(depth==0&&m.reflection>.035){
        Hit hh;Ray reflect(q,w);trace(0,reflect,hh);
        if(hh.id>=0)gloss=shade(reflect,hh,rng,1);
    }
    double f=m.reflection+(.86-m.reflection)*pow(1.-nv,5.);
    return diff*(1-f)+gloss*f;
}
unsigned char encode(double x){
    double mapped=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
    return (unsigned char)round(255*pow(sat(mapped),1./2.2));
}
