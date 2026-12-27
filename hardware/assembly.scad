// Reshoot M1 mechanical reference. Units mm. Y is mirrored in this
// assembly so the chute's +Y side appears at the bottom in plan view.
$fn=96;
post_x=222;
post_y=21.5;
chute_y=0;
arm_side=post_y<chute_y?-1:1;
assert(abs(post_y)<=58 && abs(chute_y)<=12);
assert(abs(post_y-chute_y)>=13);
module box(x,y,z,a,b,c,paint){
  color(paint) translate([x,-y,z]) cube([a,b,c],center=true);
}
module hole(x,y,d){
  translate([x,-y,-12]) cylinder(h=16,d=d);
}
module base(){
  difference(){
    box(230,0,-4.5,460,252,9,"SlateGray");
    for(x=[12,116,234,352,432],y=[-110,110]) hole(x,y,3.3);
    for(x=[7,35],y=[-12.5,12.5]) hole(x,chute_y+y,3.3);
    for(y=[-75,75]) hole(454,y,3.3);
    hole(43.6,chute_y,6.4);
  }
}
module stage(){
  // The beam extends from bolt to bolt by exactly 200 mm. Carriage
  // bolts and spacers must be matched to the actual purchased slide.
  box(post_x,arm_side*219,7,30,200,14,"DimGray");
  box(post_x,arm_side*219,19,12,200,10,"Silver");
  box(post_x,post_y+arm_side*200,29,28,32,10,"Black");
  box(post_x,post_y+arm_side*100,39,20,220,10,"Silver");
  box(post_x+21,arm_side*219,27,6,200,2,"Black");
  color("Gray") translate([post_x,-post_y,18.5]) cylinder(h=15.5,d=8);
  color("FireBrick") translate([post_x,-post_y,.5]) import("deflector.stl");
  color("Silver") translate([post_x,-post_y,.5]) cylinder(h=46,d=3);
}
base();
for(y=[-110,110]) box(230,y,10,460,12,20,"Gray");
box(454,0,10,12,208,20,"Black");
for(y=[-12.5,12.5]) box(23,y+chute_y,6,46,5,12,"Silver");
color("Snow") translate([32,-chute_y,9]) sphere(d=18);
color("FireBrick") translate([43.6,-chute_y,-12]) cylinder(d=5.2,h=26);
translate([43.6,-chute_y,-10.5]) import("pin-bushing.stl");
for(x=[73,419],y=[-110,110]) box(x,y,24,12,12,8,"Black");
stage();
