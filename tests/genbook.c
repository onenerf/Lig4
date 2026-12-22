// Gera src/livro.txt: uma letra por posição de 8 pedras ('A'+nota+18). Retoma do ponto em que parou.
#define TTN 1476395008u
#include "../src/solver.c"
#include <stdio.h>
#include <pthread.h>
#include <string.h>
#include <unistd.h>
#include <sys/mman.h>
static int total, next_; static char out[BMAX]; static int fin[8];
static void *work(void *a){for(;;){int i=__atomic_fetch_add(&next_,1,__ATOMIC_RELAXED);if(i>=total)return 0;if(out[i]!='.')continue;
 int k=bstart[8]+i;set(bp[k],bp[k]>>32,bm[k],bm[k]>>32,8,0);int s;while((s=run(~0u))==ABORT);out[i]='A'+s+18;}}
static void save(){FILE*f=fopen("src/livro.tmp","w");fwrite(out,1,total,f);fclose(f);rename("src/livro.tmp","src/livro.txt");}
int main(){madvise((void*)(((unsigned long)tt+(2<<20))&~((2UL<<20)-1)),sizeof tt-(4<<20),MADV_HUGEPAGE);total=bookEnum();memset(out,'.',total);FILE*f=fopen("src/livro.txt","r");if(f){fread(out,1,total,f);fclose(f);}
 printf("total8 %d, todas %d\n",total,bstart[9]);fflush(stdout);pthread_t t[4];for(int i=0;i<4;i++)pthread_create(t+i,0,work,0);
 while(next_<total){sleep(10);save();printf("%d\n",next_);fflush(stdout);}
 for(int i=0;i<4;i++)pthread_join(t[i],0);save();puts("fim");}
