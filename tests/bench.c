#include "../src/solver.c"
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <string.h>
static double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec/1e9;}
int main(int c,char**v){int ply=atoi(v[1]),cnt=atoi(v[2]);srand(5);double N_=0,tot=0,mx=0;
 for(int i=0;i<cnt;){u64 p=0,m=0;int n=0;while(n<ply){int col=rand()%7;u64 x=possible(m)&colMask(col);if(!x)continue;if(winCells(p,m)&x)break;p^=m;m|=x;n++;}
  if(n<ply||(winCells(p,m)&possible(m)))continue;i++;memset(tt,0,sizeof tt);double t=now();set(p,p>>32,m,m>>32,n,0);int s=run(~0u);t=now()-t;tot+=t;if(t>mx)mx=t;N_+=allNodes;if(cnt<8)printf("s=%d %.2fs %.1fM\n",s,t,nodes/1e6);}
 printf("ply %d media %.3f max %.3f nos %.1fM\n",ply,tot/cnt,mx,N_/1e6);}
