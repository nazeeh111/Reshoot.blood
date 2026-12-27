#include "optics.hpp"
// Camera looks down a 23-degree rake. Projection is shared with the viewer.
constexpr double ca=.92050485345244, sa=.39073112848927;
const Surface alloy{{.37,.394,.42},.32,.145,2}, edge{{.46,.49,.52},.51,.06};
const Surface anodized{{.032,.038,.043},.035,.21,2}, rubber{{.009,.011,.013},0,.34};
const Surface black{{.018,.019,.02},.021,.2}, red{{.72,.023,.009},.028,.09};
const Surface ivory{{.65,.663,.68},.05,.12}, screw{{.24,.25,.27},.48,.05};
void bolt(double x,double y,double z,double rad=2.25){
    disk({x,y,z},rad+.55,.22,rubber);
    disk({x,y,z+.24},rad,.74,screw,.24);
    disk({x,y,z+.63},rad*.47,.07,black,.08);
    block({x,y,z+.68},{rad*.88,.38,.1},rubber,0);
}
void board(){
    block({225,0,-28},{900,500,8},{{.013,.014,.016},.004,.2,3});
    block({230,0,-15},{487,250,19},anodized,3);
    block({230,0,-5},{471,232,8},black);
    block({230,0,-1.5},{463,211,3},{{.082,.095,.112},.019,.4,1},.15);
    for(double side:{-1,1}){
        double y=side*111;
        block({230,y,3},{468,14,19},anodized,1.8);
        block({230,side*105.7,6.6},{468,3.4,13.2},alloy,.55);
        block({230,side*107.7,12.2},{468,.7,1.2},edge,.3);
        block({230,side*111,12.1},{466,2,1.3},rubber,.5);
        block({230,side*116,10.0},{468,2.3,6},alloy,.8);
        block({230,side*120,2},{472,3,7},black);
        for(int x=8;x<=458;x+=37){
            block({double(x),y,12.72},{13,7,.85},black,.35);
            bolt(x,y,13.3,2);
        }
        for(int x:{-5,465}){
            block({double(x),side*111.,5},{15,18,21},anodized,2);
            bolt(x,side*111,15.5,3);
        }
    }
    for(int x:{-1,461}){
        block({double(x),0,6},{11,209,15},black,1);
        block({double(x),0,12},{5,208,4},alloy);
        for(int y:{-92,-22,22,92})bolt(x,y,14);
    }
    // Black rubber catch strip and twin optical receiver bodies.
    block({454,0,5},{12,208,20},rubber,2);
    block({452,0,14},{4,207,2},anodized);
    for(int y=-99;y<104;y+=5)block({452,double(y),15},{6,.6,.7},black);
    for(int s:{-1,1}){
        for(int x:{64,410}){
            block({double(x),s*111.,13},{19,20,10},black,1.4);
            block({double(x),s*109.,18},{16,14,1.1},anodized);
            block({double(x),s*101.,11},{9,3,8},rubber);
            block({double(x),s*99.4,12},{4,.3,3},red);
            bolt(x-5,s*109.,18.7,1.4);
            disk({double(x+4),s*109.,19},1.5,.4,{{.8,.09,.027},.08,.02});
        }
        block({-8,s*69.,2},{15,37,11},anodized);
        bolt(-8,s*69.,7.5);
    }
}
void chute(){
    block({1,0,4},{30,43,15},black,1.5);
    block({4,0,11.6},{21,40,3},anodized,1.2);
    for(int s:{-1,1}){
        block({18,s*12.6,5},{51,5.2,10},alloy,.9);
        block({17,s*15.9,7},{43,2,9},black);
        block({23,s*12.8,10.2},{33,1.8,.58},edge,.1);
        bolt(8,15.6*s,13.1,1.8);
    }
    block({17,0,5.9},{11,20,10},black,1.1);
    block({20,0,10},{6,18,5},anodized);
    for(int i=-1;i<=1;i++)block({6.+i*3.4,0,13.39},{1.7,11,.9},rubber);
    disk({-4,0,13.2},3.25,1,red);
}
void post(){
    disk({0,0,1},16.6,1.8,black,.8);
    disk({0,0,7},17,11.3,{{.37,.012,.005},.048,.17},1);
    disk({0,0,12.2},17,1.4,{{.14,.004,.001},.02,.21});
    disk({0,0,14.1},17,3.1,red,.95);
    disk({0,0,15.7},15.25,.3,{{.128,.006,.003},.011,.11});
    disk({0,0,15.98},14.83,.46,red,.22);
    disk({0,0,16.13},8.25,.45,{{.27,.009,.002},.024,.2});
    disk({0,0,16.52},7.59,.77,anodized,.25);
    disk({0,0,16.88},6.76,.86,alloy,.48);
    bolt(0,0,17.28,4.05);
    for(int i=0;i<24;i++){
        double a=i*3.14159265359/12.;
        double x=cos(a)*12.83,y=sin(a)*12.83;
        if(i%6==0)block({x,y,16.29},{i%12==0?3.:.8,i%12==0?.8:3.,.14},ivory,.05);
        else disk({x,y,16.29},.31,.11,ivory,.04);
    }
}
void ball(){orb({0,0,9},9,{{.35,.38,.41},.90,.052});}
void lockPin(){
    disk({0,0,7.8},2.6,15.6,alloy,.38);
    disk({0,0,15.3},2.62,1.3,red,.41);
}
int main(int argc,char**argv){
    if(argc!=5)return 2;
    string type=argv[1];
    int scale=atoi(argv[2]),samples=atoi(argv[3]);
    if(scale<1||scale>16||samples<1)return 2;
    bool plate=type=="plate";
    if(plate){
        FILE* f=fopen(".local/renders/marks.raw","rb");if(!f)return 3;
        stencils.resize(3712*1696);
        if(fread(stencils.data(),1,stencils.size(),f)!=stencils.size())return 3;
        fclose(f); board();
    } else if(type=="post")post();
    else if(type=="ball")ball();
    else if(type=="pin")lockPin();
    else if(type=="chute")chute();
    else return 2;
    shiftX=plate?0:230;
    tree(0,(int)solids.size());
    int w=(plate?526:(type=="chute"?128:80))*scale,h=(plate?272:80)*scale;
    vector<unsigned char> image(w*h*4);
    for(int j=0;j<h;j++)for(int i=0;i<w;i++){
        RNG rng{uint32_t(j*w+i+1)*2654435761U};
        V color;
        double alpha=0;
        for(int k=0;k<samples;k++){
            double x=(i+rng.next()-w*.5)/scale+(plate?230:0);
            double v=(j+rng.next()-h*.5)/scale;
            Ray ray({x,ca*v+sa*525,-sa*v+ca*525},{0,-sa,-ca});
            Hit hit;trace(0,ray,hit);
            if(hit.id>=0){
                color=color+shade(ray,hit,rng);
                alpha++;
            }else if(!plate){
                // The transparent film carries the shadow of the moving
                // mesh. The floor is the identical plane used for the plate.
                V p={x,v/ca,.002};double shadeFraction=0;
                for(int f=0;f<3;f++)if(!clear(p,light(rng,f)))shadeFraction+=.76*weight(f);
                alpha+=shadeFraction;
            }else alpha++;
        }
        color=color*(.96/max(alpha,1e-6));
        auto *out=image.data()+4*(j*w+i);
        out[0]=encode(color.x);out[1]=encode(color.y);out[2]=encode(color.z);
        out[3]=(unsigned char)round(255*sat(alpha/samples));
    }
    FILE* dst=fopen(argv[4],"wb");if(!dst)return 4;
    auto n=fwrite(image.data(),1,image.size(),dst);fclose(dst);
    return n==image.size()?0:4;
}
