// 6. Move Zeroes to End
#include <iostream>
#include <vector>
using namespace std;

void moveZeroes(vector<int>& arr) {
    int pos = 0;
    for (int i = 0; i < (int)arr.size(); i++) {
        if (arr[i] != 0) {
            swap(arr[pos], arr[i]);
            pos++;
        }
    }
}

int main() {
    vector<int> arr = {0, 1, 0, 3, 12};
    moveZeroes(arr);
    for (int x : arr) cout << x << " ";
    cout << "\n";
    return 0;
}
